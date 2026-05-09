"""
Flask Inference Server  (v2)
============================
Serves fingerprint verification and identification predictions.

Endpoints:
    POST /api/verify    - 1:1 verification (two images)
    POST /api/identify  - 1:N identification (one image)
    POST /api/enroll    - Enroll a new person
    GET  /api/health    - Health check
    GET  /api/metrics   - Model performance metrics
    GET  /api/history   - Audit log (optional ?action= filter)
    GET  /api/enrolled  - List all enrolled persons
    POST /api/encrypt   - Encrypt an image (AES-256)
    POST /api/decrypt   - Decrypt an image (AES-256)

Changes from v1:
    - /api/verify now also checks enrolled DB (not just SVM model)
    - /api/identify returns enrolled_matches with names, not just IDs
    - /api/enrolled  new endpoint – list enrolled persons + template count
    - Persistent enrolled_db saved to data/enrolled_db.json on every write
    - Graceful 503 fallback when models are absent (enrolled-DB-only mode)
    - person_id forwarded correctly in enroll proxy (was silently dropped)
    - Structured JSON logs to stderr for easier debugging
    - /api/encrypt & /api/decrypt endpoints for AES-256 image encryption

Usage:
    python scripts/server.py
"""

import os
import re
import sys
import json
import uuid
import atexit
import hashlib
import tempfile
import logging
import base64
from datetime import datetime, timezone
from functools import wraps

import secrets
import numpy as np
import joblib
import jwt
from datetime import timedelta
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from dotenv import load_dotenv
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extractor import OptimizedExtractor
from encryption import EncryptionManager
from quality_api import quality_bp
import mysql_db

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("biohealth")

# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
app = Flask(__name__)

_allowed_origins = [
    o.strip()
    for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]
CORS(app, origins=_allowed_origins)

limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=[],          # no blanket limit; set per-endpoint below
    storage_uri="memory://",
)

app.register_blueprint(quality_bp)

# ---------------------------------------------------------------------------
# User management helpers
# ---------------------------------------------------------------------------

def _load_users() -> None:
    global users_db
    try:
        users_db = mysql_db.load_all_users()
    except Exception as e:
        log.warning("Could not load users from MySQL: %s", e)
        users_db = {}

    if not users_db:
        admin_password = os.environ.get("ADMIN_PASSWORD", "")
        if not admin_password:
            log.critical(
                "FATAL: No admin user exists and ADMIN_PASSWORD env var is not set. "
                "Set ADMIN_PASSWORD in your .env file and restart the server."
            )
            sys.exit(1)
        admin_id = str(uuid.uuid4())[:8]
        ts = datetime.now(timezone.utc).isoformat()
        users_db[admin_id] = {
            "id":            admin_id,
            "username":      "admin",
            "password_hash": generate_password_hash(admin_password),
            "role":          "admin",
            "created_at":    ts,
        }
        _save_user_to_db(admin_id)
        log.warning("Created admin user from ADMIN_PASSWORD. Store this password securely.")


def _save_users() -> None:
    """Sync all users to MySQL."""
    for uid in users_db:
        _save_user_to_db(uid)


def _save_user_to_db(user_id: str) -> None:
    """Persist a single user to MySQL."""
    u = users_db.get(user_id)
    if not u:
        return
    try:
        mysql_db.save_user(u["id"], u["username"], u["password_hash"], u["role"], u["created_at"])
    except Exception as e:
        log.warning("Could not save user %s to MySQL: %s", user_id, e)


def _get_user_by_username(username: str) -> dict | None:
    for user in users_db.values():
        if user["username"] == username:
            return user
    return None


# ---------------------------------------------------------------------------
# JWT authentication decorator
# ---------------------------------------------------------------------------

def require_auth(min_role: str = "first_responder"):
    """
    Decorator that validates a JWT Bearer token and enforces a minimum role.
    If JWT_SECRET is not set this is a no-op (auth disabled — dev only).
    """
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            auth_header = request.headers.get("Authorization", "")
            token = auth_header[7:] if auth_header.startswith("Bearer ") else ""

            if not token:
                return jsonify({"error": "Authentication required", "code": 401}), 401

            try:
                payload = jwt.decode(token, _JWT_SECRET, algorithms=["HS256"])
            except jwt.ExpiredSignatureError:
                return jsonify({"error": "Session expired — please log in again", "code": 401}), 401
            except jwt.InvalidTokenError:
                return jsonify({"error": "Invalid token", "code": 401}), 401

            user_role = payload.get("role", "first_responder")
            if ROLE_HIERARCHY.get(user_role, -1) < ROLE_HIERARCHY.get(min_role, 0):
                return jsonify({"error": "Insufficient permissions for this action", "code": 403}), 403

            g.current_user = payload
            return f(*args, **kwargs)
        return decorated
    return decorator

# ---------------------------------------------------------------------------
# Tunable constants (override via environment variables)
# ---------------------------------------------------------------------------
VERIFY_DISTANCE_THRESHOLD: float = float(os.environ.get("VERIFY_DISTANCE_THRESHOLD", "50.0"))
ENROLL_DISTANCE_THRESHOLD: float = float(os.environ.get("ENROLL_DISTANCE_THRESHOLD", "50.0"))
IDENTIFY_MIN_CONFIDENCE:   float = float(os.environ.get("IDENTIFY_MIN_CONFIDENCE",   "30.0"))
AUDIT_LOG_MAX_SIZE:        int   = int(os.environ.get("AUDIT_LOG_MAX_SIZE",           "500"))
# Minimum max-class probability for KNN / multi-template gallery to return a result.
# Predictions below this are rejected as "no match" instead of returning a wrong identity.
# The train_model.py grid search computes a suggested value (saved in metrics.json).
# Override via KNN_REJECTION_THRESHOLD env var. Default 0.35 is conservative.
KNN_REJECTION_THRESHOLD:   float = float(os.environ.get("KNN_REJECTION_THRESHOLD",   "0.55"))
# Minimum SVM probability to declare a genuine match (EER threshold from training: 0.59).
SVM_PROB_THRESHOLD:        float = float(os.environ.get("SVM_PROB_THRESHOLD",        "0.59"))
MAX_NAME_LEN:              int   = 120
MAX_FIELD_LEN:             int   = 255

# ---------------------------------------------------------------------------
# Global state
# ---------------------------------------------------------------------------
extractor: OptimizedExtractor | None = None
verification_svm    = None
verification_scaler = None
identification_knn    = None
identification_scaler = None
identification_lda    = None
label_encoder         = None
gallery_vectors:     np.ndarray | None = None
gallery_labels:      np.ndarray | None = None
gallery_all_vectors: np.ndarray | None = None   # object array: per-subject vector arrays
metrics: dict | None = None
encryption_manager: EncryptionManager | None = None

# In-memory stores (backed by JSON on disk)
enrolled_db: dict[str, dict] = {}   # {person_id: {name, vectors[], contact{}}}
audit_log:   list[dict]      = []   # most-recent first, max AUDIT_LOG_MAX_SIZE

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
DATA_DIR         = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
MODELS_DIR       = os.path.join(DATA_DIR, "models")
ENROLLED_DB_PATH = os.path.join(DATA_DIR, "enrolled_db.json")
USERS_PATH       = os.path.join(DATA_DIR, "users.json")

# ---------------------------------------------------------------------------
# JWT / Auth config  (needs DATA_DIR so placed after Paths)
# ---------------------------------------------------------------------------
_JWT_SECRET = os.environ.get("JWT_SECRET", "")
if not _JWT_SECRET:
    _JWT_SECRET = secrets.token_hex(32)
    log.warning("JWT_SECRET not set — using ephemeral secret (sessions won't survive restart). Set JWT_SECRET in .env for production.")

JWT_EXPIRY_HOURS: int = int(os.environ.get("JWT_EXPIRY_HOURS", "8"))

ROLE_HIERARCHY: dict[str, int] = {
    "first_responder": 0,
    "nurse":           1,
    "admin":           2,
}

users_db: dict[str, dict] = {}


# ---------------------------------------------------------------------------
# Persistence helpers  (MySQL-backed)
# ---------------------------------------------------------------------------

def _save_enrolled_db() -> None:
    """Persist the latest state of enrolled_db to MySQL.
    Only the most-recently-added template needs saving on enroll;
    this full-sync is called on medical updates."""
    for pid, pdata in enrolled_db.items():
        try:
            mysql_db.save_patient(pid, pdata["name"], pdata.get("contact", {}), pdata.get("enrolled_at", ""))
            if pdata.get("medical"):
                mysql_db.save_medical_record(pid, pdata["medical"])
        except Exception as e:
            log.warning("MySQL sync error for %s: %s", pid, e)
    log.info("Synced enrolled_db (%d persons) to MySQL", len(enrolled_db))


def _load_enrolled_db() -> None:
    """Load enrolled_db from MySQL."""
    global enrolled_db
    try:
        enrolled_db = mysql_db.load_all_patients()
    except Exception as e:
        log.warning("Could not load enrolled_db from MySQL: %s", e)
        return
    log.info("Loaded enrolled_db: %d persons", len(enrolled_db))


# ---------------------------------------------------------------------------
# Audit log
# ---------------------------------------------------------------------------

def _hash_pii(value: str | None) -> str | None:
    """Return a short SHA-256 hex digest of a PII string, or None."""
    if value is None:
        return None
    return hashlib.sha256(value.encode()).hexdigest()[:16]


def log_event(
    action: str,
    result: str,
    confidence: float | None = None,
    subject_id: str | None = None,
    subject_name: str | None = None,
    minutiae_count: int | None = None,
    details: str | None = None,
) -> dict:
    # Auto-capture the authenticated user from Flask's request context
    performed_by: str | None = None
    try:
        performed_by = g.current_user.get("sub")
    except Exception:
        pass

    entry = {
        "id": str(uuid.uuid4())[:12],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "action": action,
        "result": result,
        "confidence": confidence,
        "subject_id": subject_id,
        # Store only a hash of the name so raw PII is never in the audit trail
        "subject_name_hash": _hash_pii(subject_name),
        "minutiae_count": minutiae_count,
        "details": details,
        "performed_by": performed_by,
    }
    audit_log.insert(0, entry)
    if len(audit_log) > AUDIT_LOG_MAX_SIZE:
        audit_log.pop()
    try:
        mysql_db.append_audit_log(entry)
    except Exception as e:
        log.warning("Could not write audit log to MySQL: %s", e)
    log.info("[%s] result=%s conf=%s id=%s", action, result, confidence, subject_id)
    return entry


# ---------------------------------------------------------------------------
# Model loading
# ---------------------------------------------------------------------------

def load_models() -> None:
    global extractor, verification_svm, verification_scaler
    global identification_knn, identification_scaler, identification_lda, label_encoder
    global gallery_vectors, gallery_labels, gallery_all_vectors, metrics, encryption_manager

    extractor = OptimizedExtractor()
    encryption_manager = EncryptionManager()

    try:
        verification_svm    = joblib.load(os.path.join(MODELS_DIR, "verification_svm.joblib"))
        verification_scaler = joblib.load(os.path.join(MODELS_DIR, "verification_scaler.joblib"))
        log.info("Loaded verification model (SVM)")
    except Exception as e:
        log.warning("Could not load verification model: %s", e)

    try:
        identification_knn    = joblib.load(os.path.join(MODELS_DIR, "identification_knn.joblib"))
        identification_scaler = joblib.load(os.path.join(MODELS_DIR, "identification_scaler.joblib"))
        identification_lda    = joblib.load(os.path.join(MODELS_DIR, "identification_lda.joblib"))
        label_encoder         = joblib.load(os.path.join(MODELS_DIR, "label_encoder.joblib"))
        log.info("Loaded identification model (KNN + LDA)")
    except Exception as e:
        log.warning("Could not load identification model: %s", e)

    try:
        gallery_data    = np.load(os.path.join(DATA_DIR, "gallery_train.npz"), allow_pickle=True)
        gallery_vectors = gallery_data["vectors"]
        gallery_labels  = gallery_data["labels"]
        if "all_vectors" in gallery_data:
            gallery_all_vectors = gallery_data["all_vectors"]
            log.info("Loaded gallery: %d subjects (multi-template)", len(gallery_labels))
        else:
            gallery_all_vectors = None
            log.info("Loaded gallery: %d subjects (single-template — re-run extract_features.py to enable multi-template)", len(gallery_labels))
    except Exception as e:
        log.warning("Could not load gallery: %s", e)
        gallery_vectors = np.array([])
        gallery_labels  = np.array([])

    try:
        with open(os.path.join(MODELS_DIR, "metrics.json")) as f:
            metrics = json.load(f)
        log.info("Loaded metrics")
    except Exception as e:
        log.warning("Could not load metrics: %s", e)
        metrics = {}

    # Test MySQL connection before loading
    if mysql_db.test_connection():
        log.info("MySQL connected to %s@%s/%s", mysql_db.DB_USER, mysql_db.DB_HOST, mysql_db.DB_NAME)
        _load_enrolled_db()
    else:
        log.error("MySQL connection FAILED — check XAMPP is running and .env DB_* settings")
        log.warning("Server will start without patient data. Enroll/identify will not persist.")
    # Always load users — _load_users() handles MySQL failure by creating admin from ADMIN_PASSWORD
    _load_users()


# ---------------------------------------------------------------------------
# Feature extraction helper
# ---------------------------------------------------------------------------

def extract_vector_from_upload(file_storage):
    """Save upload to a temp file, run extractor, return (vector, features)."""
    suffix = os.path.splitext(file_storage.filename or "image.png")[1] or ".png"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        file_storage.save(tmp)
        tmp_path = tmp.name
    try:
        features, skel, img = extractor.extract_minutiae_from_image(tmp_path)
        vector = extractor.fingerprint_to_vector(features)
        return vector, features
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


# ---------------------------------------------------------------------------
# Enrolled DB search
# ---------------------------------------------------------------------------

def _search_enrolled(
    query_vector: np.ndarray,
    top_k:        int = 5,
) -> list[dict]:
    """
    Return top-k enrolled matches by L2 vector distance.
    If LDA is loaded, project both query and stored vectors before comparison.
    """
    rows = []
    for person_id, person_data in enrolled_db.items():
        vectors = person_data.get("vectors", [])
        if not vectors:
            continue

        vecs = np.array(vectors)  # (n_templates, feature_dim)

        if identification_lda is not None and identification_scaler is not None:
            q_scaled = identification_scaler.transform(query_vector.reshape(1, -1))
            q_proj   = identification_lda.transform(q_scaled)[0]
            v_scaled = identification_scaler.transform(vecs)
            v_proj   = identification_lda.transform(v_scaled)
            dists    = np.linalg.norm(v_proj - q_proj, axis=1)
        else:
            dists = np.linalg.norm(vecs - query_vector, axis=1)

        best_dist = float(dists.min())
        conf = max(0.0, (1.0 - best_dist / (ENROLL_DISTANCE_THRESHOLD * 2)) * 100)
        rows.append({
            "person_id":  person_id,
            "name":       person_data["name"],
            "score":      round(1.0 - best_dist / (ENROLL_DISTANCE_THRESHOLD * 2), 4),
            "confidence": round(conf, 2),
            "distance":   round(best_dist, 4),
            "method":     "distance",
            "contact":    person_data.get("contact", {}),
        })

    return sorted(rows, key=lambda x: x["distance"])[:top_k]


def _lookup_patient(vector: np.ndarray) -> dict | None:
    """
    Find the best enrolled-DB match for a feature vector and return
    the patient's name, contact, and medical info if confidence is sufficient.
    Used by /api/verify to attach patient data to a confirmed match.
    """
    hits = _search_enrolled(vector, top_k=1)
    if not hits:
        return None
    top = hits[0]
    if top["confidence"] < IDENTIFY_MIN_CONFIDENCE:
        return None
    pid = top["person_id"]
    person = enrolled_db.get(pid, {})
    return {
        "person_id": pid,
        "name":      top["name"],
        "confidence": top["confidence"],
        "contact":   person.get("contact", {}),
        "medical":   person.get("medical", {}),
    }


# ---------------------------------------------------------------------------
# Routes: Health & Metadata
# ---------------------------------------------------------------------------

@app.route("/api/health", methods=["GET"])
def health():  # public — no auth needed
    return jsonify({
        "status": "ok",
        "version": "2.0",
        "models_loaded": {
            "verification":   verification_svm    is not None,
            "identification": identification_knn  is not None,
            "gallery":        gallery_vectors is not None and len(gallery_vectors) > 0,
        },
        "gallery_size":    int(len(gallery_labels)) if gallery_labels is not None else 0,
        "enrolled_count":  len(enrolled_db),
        "encryption":      encryption_manager is not None,
    })


@app.route("/api/metrics", methods=["GET"])
@require_auth("nurse")
def get_metrics():
    if not metrics:
        return jsonify({"error": "No metrics available", "code": 404}), 404
    return jsonify(metrics)


@app.route("/api/enrolled", methods=["GET"])
@require_auth("nurse")
def list_enrolled():
    """Return all enrolled persons with template counts (no raw vectors)."""
    persons = [
        {
            "person_id":      pid,
            "name":           pdata["name"],
            "template_count": len(pdata["vectors"]),
            "enrolled_at":    pdata.get("enrolled_at"),
            "contact":        pdata.get("contact", {}),
        }
        for pid, pdata in enrolled_db.items()
    ]
    return jsonify({"persons": persons, "total": len(persons)})


@app.route("/api/history", methods=["GET"])
@require_auth("admin")
def get_history():
    """Return paginated audit log, optionally filtered by ?action=."""
    action_filter = request.args.get("action")
    try:
        limit  = max(1, min(500, int(request.args.get("limit",  "50"))))
        offset = max(0, int(request.args.get("offset", "0")))
    except ValueError:
        return jsonify({"error": "limit and offset must be integers", "code": 400}), 400

    entries = (
        [e for e in audit_log if e["action"] == action_filter]
        if action_filter in ("verify", "identify", "enroll", "encrypt", "decrypt")
        else list(audit_log)
    )
    total = len(entries)
    page  = entries[offset : offset + limit]
    return jsonify({"entries": page, "total": total, "limit": limit, "offset": offset})


# ---------------------------------------------------------------------------
# Routes: Encryption
# ---------------------------------------------------------------------------

@app.route("/api/encrypt", methods=["POST"])
@require_auth("nurse")
@limiter.limit("30 per minute")
def encrypt_image():
    """Encrypt an uploaded image using AES-256-CBC."""
    if encryption_manager is None:
        return jsonify({"error": "Encryption not available"}), 503

    if "image" not in request.files:
        return jsonify({"error": "Image file required"}), 400

    try:
        file_storage = request.files["image"]
        suffix = os.path.splitext(file_storage.filename or "image.png")[1] or ".png"
        
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            file_storage.save(tmp)
            tmp_path = tmp.name
        
        try:
            with open(tmp_path, "rb") as f:
                image_data = f.read()
            
            encrypted_data, iv = encryption_manager.encrypt(image_data)
            encrypted_b64 = base64.b64encode(encrypted_data).decode("utf-8")
            iv_b64 = base64.b64encode(iv).decode("utf-8")
            
            log_event(
                action="encrypt",
                result="success",
                details=f"Encrypted {file_storage.filename} ({len(image_data)} bytes)",
            )
            
            return jsonify({
                "success": True,
                "filename": file_storage.filename,
                "original_size": len(image_data),
                "encrypted_size": len(encrypted_data),
                "iv": iv_b64,
                "ciphertext": encrypted_b64,
            })
        finally:
            os.unlink(tmp_path)
    
    except Exception as e:
        log_event("encrypt", "error", details=str(e))
        return jsonify({"error": str(e)}), 500


@app.route("/api/decrypt", methods=["POST"])
@require_auth("nurse")
@limiter.limit("30 per minute")
def decrypt_image():
    """Decrypt a base64-encoded encrypted image."""
    if encryption_manager is None:
        return jsonify({"error": "Encryption not available"}), 503

    try:
        data = request.get_json()
        if not data or "ciphertext" not in data or "iv" not in data:
            return jsonify({"error": "ciphertext and iv required in JSON body"}), 400
        
        ciphertext_b64 = data["ciphertext"]
        iv_b64 = data["iv"]
        
        encrypted_data = base64.b64decode(ciphertext_b64)
        iv = base64.b64decode(iv_b64)
        
        decrypted_data = encryption_manager.decrypt(encrypted_data, iv)
        
        log_event(
            action="decrypt",
            result="success",
            details=f"Decrypted {len(encrypted_data)} bytes",
        )
        
        # Return as base64 for transport
        decrypted_b64 = base64.b64encode(decrypted_data).decode("utf-8")
        return jsonify({
            "success": True,
            "decrypted_size": len(decrypted_data),
            "image_data": decrypted_b64,
        })
    
    except Exception as e:
        log_event("decrypt", "error", details=str(e))
        return jsonify({"error": str(e)}), 500


# ---------------------------------------------------------------------------
# Routes: Biometric Operations
# ---------------------------------------------------------------------------

@app.route("/api/verify", methods=["POST"])
@require_auth("nurse")
@limiter.limit("20 per minute")
def verify():
    """
    1:1 Verification.

    Primary:  SVM model (if loaded) on absolute-difference feature vector.
    Fallback: Enrolled-DB distance check when SVM is unavailable.
    """
    if "image1" not in request.files or "image2" not in request.files:
        return jsonify({"error": "Two images required (image1, image2)", "code": 400}), 400

    try:
        v1, f1 = extract_vector_from_upload(request.files["image1"])
        v2, f2 = extract_vector_from_upload(request.files["image2"])
    except Exception as e:
        log_event("verify", "error", details=str(e))
        return jsonify({"error": str(e), "code": 500}), 500

    # ---- SVM path (primary) ----
    if verification_svm is not None:
        try:
            diff        = np.abs(v1 - v2).reshape(1, -1)
            diff_scaled = verification_scaler.transform(diff)
            prediction  = verification_svm.predict(diff_scaled)[0]
            probs       = verification_svm.predict_proba(diff_scaled)[0]

            match_score = float(probs[1])
            is_match    = bool(prediction == 1) and match_score >= SVM_PROB_THRESHOLD
            log_event(
                action="verify",
                result="match" if is_match else "no_match",
                confidence=round(match_score * 100, 2),
                minutiae_count=f1["n_minutiae"],
                details=f"SVM | img1={f1['n_minutiae']} min, img2={f2['n_minutiae']} min",
            )
            return jsonify({
                "match":            is_match,
                "score":            round(match_score, 4),
                "confidence":       round(match_score * 100, 2),
                "threshold":        SVM_PROB_THRESHOLD,
                "method":           "svm",
                "image1_minutiae":  f1["n_minutiae"],
                "image2_minutiae":  f2["n_minutiae"],
                "patient":          _lookup_patient(v1) if is_match else None,
            })
        except Exception as e:
            log.warning("SVM verify failed, falling back to distance: %s", e)

    # ---- Distance fallback (last resort — degraded mode) ----
    dist       = float(np.linalg.norm(v1 - v2))
    is_match   = dist < VERIFY_DISTANCE_THRESHOLD
    confidence = max(0.0, round((1.0 - dist / (VERIFY_DISTANCE_THRESHOLD * 2)) * 100, 2))
    log_event(
        action="verify",
        result="match" if is_match else "no_match",
        confidence=confidence,
        minutiae_count=f1["n_minutiae"],
        details=f"distance={dist:.2f} | img1={f1['n_minutiae']} min, img2={f2['n_minutiae']} min",
    )
    return jsonify({
        "match":           is_match,
        "score":           round(1.0 - dist / (VERIFY_DISTANCE_THRESHOLD * 2), 4),
        "confidence":      confidence,
        "threshold":       VERIFY_DISTANCE_THRESHOLD,
        "method":          "distance_fallback",
        "image1_minutiae": f1["n_minutiae"],
        "image2_minutiae": f2["n_minutiae"],
        "patient":         _lookup_patient(v1) if is_match else None,
    })


@app.route("/api/identify", methods=["POST"])
@require_auth("first_responder")
@limiter.limit("20 per minute")
def identify():
    """1:N Identification — find matching subject from gallery + enrolled DB."""
    if "image" not in request.files:
        return jsonify({"error": "One image required (image)", "code": 400}), 400

    try:
        vector, features = extract_vector_from_upload(request.files["image"])
    except Exception as e:
        log_event("identify", "error", details=str(e))
        return jsonify({"error": str(e), "code": 500}), 500

    # ---- Multi-template gallery best-match (primary) ----
    # For each gallery subject, scale+LDA-project the query and all stored sample
    # vectors, take the minimum L2 distance (best match), then rank.
    gallery_results: list[dict] = []
    if gallery_all_vectors is not None and identification_scaler is not None:
        try:
            query_scaled = identification_scaler.transform(vector.reshape(1, -1))
            if identification_lda is not None:
                query_proj = identification_lda.transform(query_scaled)[0]
            else:
                query_proj = query_scaled[0]
            scored = []
            for i, label in enumerate(gallery_labels):
                subject_vecs = gallery_all_vectors[i]
                if subject_vecs is None or len(subject_vecs) == 0:
                    continue
                subject_scaled = identification_scaler.transform(
                    np.array(subject_vecs, dtype=float)
                )
                if identification_lda is not None:
                    subject_proj = identification_lda.transform(subject_scaled)
                else:
                    subject_proj = subject_scaled
                dists = np.linalg.norm(subject_proj - query_proj, axis=1)
                best_dist = float(dists.min())
                norm_score = max(0.0, 1.0 - best_dist / (ENROLL_DISTANCE_THRESHOLD * 2))
                scored.append((label, norm_score))
            scored.sort(key=lambda x: x[1], reverse=True)
            for rank, (label, score) in enumerate(scored[:5]):
                if score < KNN_REJECTION_THRESHOLD:
                    break
                gallery_results.append({
                    "rank":       rank + 1,
                    "subject_id": str(label),
                    "score":      round(score, 4),
                    "confidence": round(score * 100, 2),
                    "method":     "gallery_multitemplate",
                })
        except Exception as e:
            log.warning("Multi-template gallery search failed: %s", e)

    # ---- KNN + LDA path (fallback when gallery_all_vectors unavailable) ----
    if not gallery_results and identification_knn is not None and identification_scaler is not None:
        try:
            vector_scaled = identification_scaler.transform(vector.reshape(1, -1))
            if identification_lda is not None:
                vector_proj = identification_lda.transform(vector_scaled)
            else:
                vector_proj = vector_scaled
            probs    = identification_knn.predict_proba(vector_proj)[0]
            max_conf = float(probs.max())
            if max_conf >= KNN_REJECTION_THRESHOLD:
                classes     = identification_knn.classes_
                top_indices = np.argsort(probs)[::-1][:5]
                for rank, idx in enumerate(top_indices):
                    conf = float(probs[idx])
                    if conf < KNN_REJECTION_THRESHOLD:
                        break
                    orig_label = label_encoder.inverse_transform([classes[idx]])[0]
                    gallery_results.append({
                        "rank":       rank + 1,
                        "subject_id": str(orig_label),
                        "score":      round(conf, 4),
                        "confidence": round(conf * 100, 2),
                        "method":     "knn_lda",
                    })
            else:
                log.info("KNN rejected (max_conf=%.3f < threshold=%.3f)", max_conf, KNN_REJECTION_THRESHOLD)
        except Exception as e:
            log.warning("KNN identify failed: %s", e)

    # ---- Enrolled DB search (vector distance) ----
    enrolled_results = _search_enrolled(vector)

    top_gallery  = gallery_results[0]  if gallery_results  else None
    top_enrolled = enrolled_results[0] if enrolled_results else None

    gallery_conf  = float(top_gallery["confidence"])  if top_gallery  else 0.0
    enrolled_conf = float(top_enrolled["confidence"]) if top_enrolled else 0.0

    if top_gallery and gallery_conf > 0 and gallery_conf >= enrolled_conf:
        subject_id    = top_gallery["subject_id"]
        enrolled_info = enrolled_db.get(subject_id, {})
        top_match = {
            **top_gallery,
            "name":    enrolled_info.get("name", subject_id),
            "contact": enrolled_info.get("contact", {}),
            "medical": enrolled_info.get("medical", {}),
        }
        top_source = top_gallery.get("method", "gallery")
    elif top_enrolled:
        pid = top_enrolled["person_id"]
        top_match = {
            "rank":       1,
            "subject_id": pid,
            "name":       top_enrolled["name"],
            "score":      top_enrolled["score"],
            "confidence": top_enrolled["confidence"],
            "method":     top_enrolled["method"],
            "contact":    top_enrolled.get("contact", {}),
            "medical":    enrolled_db.get(pid, {}).get("medical", {}),
        }
        top_source = "enrolled"
    else:
        top_match  = None
        top_source = "none"

    log_event(
        action="identify",
        result="found" if top_match and top_match["confidence"] > IDENTIFY_MIN_CONFIDENCE else "no_match",
        confidence=top_match["confidence"] if top_match else None,
        subject_id=top_match["subject_id"] if top_match else None,
        minutiae_count=features["n_minutiae"],
        details=f"source={top_source} | {top_match['subject_id']} ({top_match['confidence']:.1f}%)" if top_match else "No match",
    )

    return jsonify({
        "results":          gallery_results,
        "top_match":        top_match,
        "top_source":       top_source,
        "enrolled_matches": enrolled_results,
        "query_minutiae":   features["n_minutiae"],
    })


def _sanitize_str(value: str | None, max_len: int) -> str | None:
    """Strip whitespace and enforce a maximum length. Returns None for empty."""
    if value is None:
        return None
    value = value.strip()[:max_len]
    return value or None


def _valid_email(email: str | None) -> bool:
    if not email:
        return True  # optional field
    return bool(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email))


@app.route("/api/enroll", methods=["POST"])
@require_auth("admin")
@limiter.limit("10 per minute")
def enroll():
    """Enroll a new fingerprint template for a person."""
    if "image" not in request.files:
        return jsonify({"error": "Image required", "code": 400}), 400

    name  = _sanitize_str(request.form.get("name", "Unknown"), MAX_NAME_LEN) or "Unknown"
    phone = _sanitize_str(request.form.get("phone"), MAX_FIELD_LEN)
    email = _sanitize_str(request.form.get("email"), MAX_FIELD_LEN)

    if not _valid_email(email):
        return jsonify({"error": "Invalid email address", "code": 400}), 400

    try:
        vector, features = extract_vector_from_upload(request.files["image"])
    except Exception as e:
        log_event("enroll", "error", subject_name=name, details=str(e))
        return jsonify({"error": str(e), "code": 500}), 500

    # Resolve person_id
    person_id = _sanitize_str(request.form.get("person_id"), 64) or None
    if not person_id:
        for pid, pdata in enrolled_db.items():
            if pdata["name"] == name:
                person_id = pid
                break
    if not person_id:
        person_id = str(uuid.uuid4())[:8]

    contact = {
        "phone":         phone,
        "email":         email,
        "date_of_birth": _sanitize_str(request.form.get("date_of_birth"), MAX_FIELD_LEN),
        "gender":        _sanitize_str(request.form.get("gender"), 32),
        "national_id":   _sanitize_str(request.form.get("national_id"), MAX_FIELD_LEN),
        "address":       _sanitize_str(request.form.get("address"), MAX_FIELD_LEN),
    }
    # Strip None values so the dict stays clean
    contact = {k: v for k, v in contact.items() if v is not None}

    enrolled_at = datetime.now(timezone.utc).isoformat()
    if person_id not in enrolled_db:
        enrolled_db[person_id] = {
            "name":               name,
            "vectors":            [],
            "minutiae_templates": [],
            "contact":            contact,
            "enrolled_at":        enrolled_at,
            "medical":            {},
        }
    else:
        # Update contact fields on subsequent template enrollments
        enrolled_db[person_id]["contact"].update(contact)

    enrolled_db[person_id]["vectors"].append(vector)
    enrolled_db[person_id].setdefault("minutiae_templates", []).append(features["minutiae"])

    # Persist to MySQL
    try:
        mysql_db.save_patient(person_id, name, enrolled_db[person_id]["contact"], enrolled_db[person_id]["enrolled_at"])
        template_index = len(enrolled_db[person_id]["vectors"])
        mysql_db.save_fingerprint_template(person_id, vector, features["minutiae"], template_index)
    except Exception as e:
        log.error("MySQL enroll write failed: %s", e)

    total = len(enrolled_db[person_id]["vectors"])

    log_event(
        action="enroll",
        result="enrolled",
        subject_id=person_id,
        subject_name=name,
        minutiae_count=features["n_minutiae"],
        details=f"Template #{total}",
    )

    return jsonify({
        "success":           True,
        "person_id":         person_id,
        "name":              name,
        "total_templates":   total,
        "minutiae_detected": features["n_minutiae"],
        "enrolled_at":       enrolled_db[person_id]["enrolled_at"],
    })


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------

@app.route("/api/auth/login", methods=["POST"])
@limiter.limit("5 per minute")
def login():
    """Authenticate with username + password, return a signed JWT."""
    data = request.get_json(force=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))

    if not username or not password:
        return jsonify({"error": "username and password are required"}), 400

    user = _get_user_by_username(username)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid username or password"}), 401

    payload = {
        "sub":      user["id"],
        "username": user["username"],
        "role":     user["role"],
        "exp":      datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRY_HOURS),
        "iat":      datetime.now(timezone.utc),
    }
    token = jwt.encode(payload, _JWT_SECRET, algorithm="HS256")
    log.info("Login: %s (%s)", username, user["role"])
    return jsonify({
        "success":    True,
        "token":      token,
        "username":   user["username"],
        "role":       user["role"],
        "expires_in": JWT_EXPIRY_HOURS * 3600,
    })


@app.route("/api/auth/logout", methods=["POST"])
@require_auth()
def logout():
    """Logout — JWT is stateless so this just signals the client to drop its token."""
    log.info("Logout: %s", g.current_user.get("username"))
    return jsonify({"success": True, "message": "Logged out successfully"})


@app.route("/api/auth/users", methods=["GET"])
@require_auth("admin")
def list_users():
    return jsonify({
        "users": [
            {"id": u["id"], "username": u["username"], "role": u["role"], "created_at": u["created_at"]}
            for u in users_db.values()
        ]
    })


@app.route("/api/auth/users", methods=["POST"])
@require_auth("admin")
def create_user():
    data = request.get_json(force=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    role     = str(data.get("role", "first_responder"))

    if not username or not password:
        return jsonify({"error": "username and password are required"}), 400
    if role not in ROLE_HIERARCHY:
        return jsonify({"error": f"Invalid role. Must be one of: {list(ROLE_HIERARCHY)}"}), 400
    if _get_user_by_username(username):
        return jsonify({"error": "Username already exists"}), 409

    user_id = str(uuid.uuid4())[:8]
    users_db[user_id] = {
        "id":            user_id,
        "username":      username,
        "password_hash": generate_password_hash(password),
        "role":          role,
        "created_at":    datetime.now(timezone.utc).isoformat(),
    }
    _save_user_to_db(user_id)
    log.info("Created user %s (role: %s) by %s", username, role, g.current_user.get("username"))
    return jsonify({"success": True, "user_id": user_id, "username": username, "role": role})


@app.route("/api/auth/users/<user_id>", methods=["DELETE"])
@require_auth("admin")
def delete_user(user_id: str):
    if user_id not in users_db:
        return jsonify({"error": "User not found"}), 404
    if users_db[user_id]["username"] == g.current_user.get("username"):
        return jsonify({"error": "Cannot delete your own account"}), 400
    del users_db[user_id]
    try:
        mysql_db.delete_user(user_id)
    except Exception as e:
        log.warning("Could not delete user from MySQL: %s", e)
    return jsonify({"success": True})


# ---------------------------------------------------------------------------
# Medical record endpoints
# ---------------------------------------------------------------------------

_MEDICAL_FIELDS = frozenset([
    "blood_type", "allergies", "medications", "conditions",
    "emergency_contacts", "primary_physician", "primary_hospital",
    "insurance", "dnr", "notes",
])


@app.route("/api/patient/<person_id>/medical", methods=["GET"])
@require_auth("first_responder")
def get_medical_record(person_id: str):
    if person_id not in enrolled_db:
        return jsonify({"error": "Person not found"}), 404
    medical = enrolled_db[person_id].get("medical", {})
    return jsonify({
        "person_id": person_id,
        "name":      enrolled_db[person_id]["name"],
        "medical":   medical,
    })


@app.route("/api/patient/<person_id>/medical", methods=["POST"])
@require_auth("nurse")
def upsert_medical_record(person_id: str):
    if person_id not in enrolled_db:
        return jsonify({"error": "Person not found"}), 404

    data = request.get_json(force=True) or {}

    unknown = set(data.keys()) - _MEDICAL_FIELDS
    if unknown:
        return jsonify({"error": f"Unknown fields: {sorted(unknown)}"}), 400

    list_fields = {"allergies", "medications", "conditions", "emergency_contacts"}
    for field in list_fields & set(data.keys()):
        if not isinstance(data[field], list):
            return jsonify({"error": f"'{field}' must be a list"}), 400

    current = enrolled_db[person_id].get("medical", {})
    current.update(data)
    current["updated_at"] = datetime.now(timezone.utc).isoformat()
    enrolled_db[person_id]["medical"] = current

    try:
        mysql_db.save_medical_record(person_id, current)
    except Exception as e:
        log.error("MySQL medical record save failed for %s: %s", person_id, e)

    log.info("Medical record updated for %s (%s)", person_id, enrolled_db[person_id]["name"])
    return jsonify({
        "success":   True,
        "person_id": person_id,
        "medical":   current,
    })


# ---------------------------------------------------------------------------
# Treatment log endpoint (first_responder+)
# ---------------------------------------------------------------------------

@app.route("/api/patient/<person_id>/treatment", methods=["POST"])
@require_auth("first_responder")
@limiter.limit("30 per minute")
def add_treatment_note(person_id: str):
    """
    Append a timestamped treatment/medication note to the patient record.
    Accessible by first_responders — they cannot modify clinical fields,
    only append to the treatment log.
    """
    if person_id not in enrolled_db:
        return jsonify({"error": "Person not found"}), 404

    data = request.get_json(force=True) or {}
    note = str(data.get("note", "")).strip()
    if not note:
        return jsonify({"error": "note is required"}), 400
    if len(note) > 2000:
        return jsonify({"error": "Note exceeds 2000 character limit"}), 400

    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    responder = g.current_user.get("username", "responder")
    entry = f"[{ts} — {responder}] {note}"

    current = enrolled_db[person_id].get("medical", {})
    existing = current.get("treatment_log", "")
    current["treatment_log"] = f"{existing}\n{entry}".strip()
    current["updated_at"] = datetime.now(timezone.utc).isoformat()
    enrolled_db[person_id]["medical"] = current

    try:
        mysql_db.save_medical_record(person_id, current)
    except Exception as e:
        log.error("MySQL treatment log write failed: %s", e)

    log_event(
        action="treatment_note",
        result="recorded",
        subject_id=person_id,
        subject_name=enrolled_db[person_id]["name"],
        details=f"Note by {responder}: {note[:80]}{'…' if len(note) > 80 else ''}",
    )

    return jsonify({
        "success":       True,
        "treatment_log": current["treatment_log"],
        "recorded_at":   ts,
    })


# ---------------------------------------------------------------------------
# Graceful shutdown
# ---------------------------------------------------------------------------

def _on_shutdown() -> None:
    """Clear the extractor cache on exit. MySQL writes happen immediately so no flush needed."""
    log.info("Server shutting down...")
    try:
        if extractor is not None:
            extractor.clear_cache()
    except Exception as e:
        log.error("Failed to clear extractor cache on shutdown: %s", e)
    log.info("Shutdown complete.")


atexit.register(_on_shutdown)


if __name__ == "__main__":
    # Enforce ALLOWED_ORIGINS in non-development environments
    _flask_env = os.environ.get("FLASK_ENV", "")
    if _flask_env != "development" and "ALLOWED_ORIGINS" not in os.environ:
        log.critical(
            "FATAL: ALLOWED_ORIGINS env var is not set and FLASK_ENV != 'development'. "
            "Set ALLOWED_ORIGINS to your frontend origin (e.g. https://yourapp.com) "
            "or set FLASK_ENV=development to allow the localhost default."
        )
        sys.exit(1)

    print("=" * 70)
    print("FINGERPRINT INFERENCE SERVER  v2 (WITH ENCRYPTION & USER MANAGEMENT)")
    print("=" * 70)
    print()
    print("Loading models...")
    load_models()
    print()
    print(f"Enrolled persons loaded: {len(enrolled_db)}")
    print()
    print("=" * 70)
    print("Starting server on http://localhost:5000")
    print("=" * 70)
    print()
    print("Available endpoints:")
    print("  GET  /api/health          - Server health & model status")
    print("  GET  /api/metrics         - Model performance metrics")
    print("  GET  /api/enrolled        - List all enrolled persons")
    print("  GET  /api/history         - Audit log")
    print("  POST /api/verify          - 1:1 fingerprint verification")
    print("  POST /api/identify        - 1:N fingerprint identification")
    print("  POST /api/enroll          - Enroll new fingerprint")
    print("  POST /api/encrypt         - Encrypt image (AES-256)")
    print("  POST /api/decrypt         - Decrypt image (AES-256)")
    print()
    port = int(os.environ.get("FLASK_PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
