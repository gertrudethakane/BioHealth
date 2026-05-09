import os
import sys
import tempfile
from flask import Blueprint, request, jsonify

# Add parent dir for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quality_assessment import assess_fingerprint_quality, batch_assess_quality

quality_bp = Blueprint("quality", __name__, url_prefix="/api/quality")

ALLOWED_EXTENSIONS = {"tif", "tiff", "bmp", "png", "jpg", "jpeg"}


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def _save_upload_to_tmp(file_storage) -> str:
    """Save an upload to a uniquely-named temp file; returns the path."""
    ext = os.path.splitext(file_storage.filename or "image.png")[1] or ".png"
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        file_storage.save(tmp)
        return tmp.name


@quality_bp.route("/assess", methods=["POST"])
def assess_image_quality():
    """
    Assess fingerprint image quality.

    Request:
        - image: File upload (required)
        - threshold: Quality threshold 0-100 (optional, default: 30)

    Response:
        {
            "quality_score": 75.5,
            "passes_threshold": true,
            "contrast": 42.3,
            "entropy": 0.92,
            "ridge_density": 0.67,
            "reason": "Pass"
        }
    """
    if "image" not in request.files:
        return jsonify({"error": "No image provided"}), 400

    file = request.files["image"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400

    if not allowed_file(file.filename):
        return (
            jsonify({"error": "Invalid file format. Supported: TIF, BMP, PNG, JPG"}),
            400,
        )

    filepath = None
    try:
        filepath = _save_upload_to_tmp(file)
        threshold = request.args.get("threshold", 30, type=float)
        threshold = max(0, min(100, threshold))
        result = assess_fingerprint_quality(filepath, min_quality=threshold)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": f"Assessment failed: {str(e)}"}), 500
    finally:
        if filepath and os.path.exists(filepath):
            os.remove(filepath)


@quality_bp.route("/batch", methods=["POST"])
def batch_assess():
    """
    Assess quality for multiple fingerprint images.

    Request:
        - Multiple files with field name 'images'
        - threshold: Quality threshold 0-100 (optional)

    Response:
        {
            "passed": [
                {"path": "file1.jpg", "quality_score": 75, ...}
            ],
            "failed": [
                {"path": "file2.jpg", "quality_score": 20, ...}
            ],
            "summary": {
                "total": 2,
                "passed": 1,
                "failed": 1,
                "pass_rate": 50
            }
        }
    """
    if "images" not in request.files:
        return jsonify({"error": "No images provided"}), 400

    files = request.files.getlist("images")
    if not files or all(f.filename == "" for f in files):
        return jsonify({"error": "No files selected"}), 400

    filepaths = []
    try:
        threshold = request.args.get("threshold", 30, type=float)
        threshold = max(0, min(100, threshold))

        for file in files:
            if allowed_file(file.filename):
                filepaths.append(_save_upload_to_tmp(file))

        if not filepaths:
            return jsonify({"error": "No valid file formats"}), 400

        passed, failed = batch_assess_quality(filepaths, min_quality=threshold)

        # Generate summary
        total = len(passed) + len(failed)
        summary = {
            "total": total,
            "passed": len(passed),
            "failed": len(failed),
            "pass_rate": (len(passed) / total * 100) if total > 0 else 0,
            "average_quality": sum(p["quality_score"] for p in passed + failed) / total
            if total > 0
            else 0,
        }

        return jsonify({"passed": passed, "failed": failed, "summary": summary}), 200

    except Exception as e:
        return jsonify({"error": f"Batch assessment failed: {str(e)}"}), 500
    finally:
        for fp in filepaths:
            if os.path.exists(fp):
                os.remove(fp)
