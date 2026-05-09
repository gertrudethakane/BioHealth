"""
MySQL Database Layer
====================
Replaces JSON file persistence with MySQL (XAMPP / MariaDB).

Connection is configured via environment variables in .env:
    DB_HOST     = localhost
    DB_PORT     = 3306
    DB_NAME     = biohealth
    DB_USER     = root
    DB_PASSWORD = (empty by default in XAMPP)

All heavy in-memory caches (enrolled_db, users_db, audit_log)
remain in server.py — this module is purely the persistence layer.
"""

import hashlib
import json
import logging
import os
from datetime import datetime, timezone
from typing import Optional

import numpy as np
import pymysql
import pymysql.cursors

log = logging.getLogger("biohealth")

# ---------------------------------------------------------------------------
# Connection config (read from environment)
# ---------------------------------------------------------------------------
DB_HOST     = os.environ.get("DB_HOST",     "localhost")
DB_PORT     = int(os.environ.get("DB_PORT", "3306"))
DB_NAME     = os.environ.get("DB_NAME",     "biohealth")
DB_USER     = os.environ.get("DB_USER",     "root")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "")


def get_conn() -> pymysql.Connection:
    """Return a new autocommit-off connection. Caller must commit or rollback."""
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=False,
    )


def test_connection() -> bool:
    """Return True if MySQL is reachable, False otherwise."""
    try:
        conn = get_conn()
        conn.ping()
        conn.close()
        return True
    except Exception as e:
        log.error("MySQL connection failed: %s", e)
        return False


# ---------------------------------------------------------------------------
# Numpy helpers
# ---------------------------------------------------------------------------

def _vec_to_bytes(v: np.ndarray) -> bytes:
    return v.astype(np.float32).tobytes()

def _bytes_to_vec(b: bytes) -> np.ndarray:
    return np.frombuffer(b, dtype=np.float32).copy()

def _native(obj):
    """Recursively convert numpy types to Python natives for JSON serialisation."""
    if isinstance(obj, dict):   return {k: _native(v) for k, v in obj.items()}
    if isinstance(obj, list):   return [_native(v) for v in obj]
    if isinstance(obj, np.integer): return int(obj)
    if isinstance(obj, np.floating): return float(obj)
    if isinstance(obj, np.ndarray): return obj.tolist()
    return obj


# ---------------------------------------------------------------------------
# Patient / enrolled_db operations
# ---------------------------------------------------------------------------

def save_patient(person_id: str, name: str, contact: dict, enrolled_at: str) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO patients (person_id, name, date_of_birth, gender, national_id,
                                      phone, email, address, enrolled_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    name         = VALUES(name),
                    date_of_birth = VALUES(date_of_birth),
                    gender       = VALUES(gender),
                    national_id  = VALUES(national_id),
                    phone        = VALUES(phone),
                    email        = VALUES(email),
                    address      = VALUES(address)
            """, (
                person_id, name,
                contact.get("date_of_birth"),
                contact.get("gender"),
                contact.get("national_id"),
                contact.get("phone"),
                contact.get("email"),
                contact.get("address"),
                enrolled_at,
            ))
        conn.commit()
    finally:
        conn.close()


def save_fingerprint_template(
    person_id: str,
    feature_vector: np.ndarray,
    minutiae_template: list,
    template_index: int,
) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO fingerprints (person_id, feature_vector, minutiae_template, template_index)
                VALUES (%s, %s, %s, %s)
            """, (
                person_id,
                _vec_to_bytes(feature_vector),
                json.dumps(_native(minutiae_template)),
                template_index,
            ))
        conn.commit()
    finally:
        conn.close()


def load_all_patients() -> dict:
    """
    Return enrolled_db dict in the same shape server.py expects:
    {person_id: {name, vectors[], minutiae_templates[], contact{}, enrolled_at, medical{}}}
    """
    conn = get_conn()
    result: dict = {}
    try:
        with conn.cursor() as cur:
            # Load patients
            cur.execute("SELECT * FROM patients")
            for row in cur.fetchall():
                pid = row["person_id"]
                result[pid] = {
                    "name":               row["name"],
                    "vectors":            [],
                    "minutiae_templates": [],
                    "contact": {
                        "date_of_birth": row.get("date_of_birth"),
                        "gender":        row.get("gender"),
                        "national_id":   row.get("national_id"),
                        "phone":         row.get("phone"),
                        "email":         row.get("email"),
                        "address":       row.get("address"),
                    },
                    "enrolled_at": row["enrolled_at"].isoformat() if isinstance(row["enrolled_at"], datetime) else row["enrolled_at"],
                    "medical": {},
                }

            # Load fingerprint vectors
            cur.execute("SELECT person_id, feature_vector, minutiae_template FROM fingerprints ORDER BY person_id, template_index ASC")
            for row in cur.fetchall():
                pid = row["person_id"]
                if pid not in result:
                    continue
                result[pid]["vectors"].append(_bytes_to_vec(row["feature_vector"]))
                tmpl = json.loads(row["minutiae_template"]) if row["minutiae_template"] else []
                result[pid]["minutiae_templates"].append(tmpl)

            # Load medical records
            cur.execute("SELECT * FROM medical_records")
            for row in cur.fetchall():
                pid = row["person_id"]
                if pid not in result:
                    continue
                result[pid]["medical"] = {
                    "blood_type":          row.get("blood_type"),
                    "allergies":           json.loads(row["allergies"])           if row.get("allergies")           else [],
                    "medications":         json.loads(row["medications"])         if row.get("medications")         else [],
                    "conditions":          json.loads(row["conditions_list"])     if row.get("conditions_list")     else [],
                    "emergency_contacts":  json.loads(row["emergency_contacts"])  if row.get("emergency_contacts")  else [],
                    "primary_physician":   row.get("primary_physician"),
                    "primary_hospital":    row.get("primary_hospital"),
                    "insurance":           row.get("insurance"),
                    "dnr":                 bool(row.get("dnr", False)),
                    "notes":               row.get("notes"),
                    "treatment_log":       row.get("treatment_log"),
                    "updated_at":          row["updated_at"].isoformat() if isinstance(row.get("updated_at"), datetime) else row.get("updated_at"),
                }
                # Remove None values
                result[pid]["medical"] = {k: v for k, v in result[pid]["medical"].items() if v is not None and v != [] and v != ""}

    finally:
        conn.close()

    log.info("Loaded %d patients from MySQL", len(result))
    return result


# ---------------------------------------------------------------------------
# Medical record operations
# ---------------------------------------------------------------------------

def save_medical_record(person_id: str, medical: dict) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO medical_records
                    (person_id, blood_type, allergies, medications, conditions_list,
                     emergency_contacts, primary_physician, primary_hospital,
                     insurance, dnr, notes, treatment_log)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    blood_type         = VALUES(blood_type),
                    allergies          = VALUES(allergies),
                    medications        = VALUES(medications),
                    conditions_list    = VALUES(conditions_list),
                    emergency_contacts = VALUES(emergency_contacts),
                    primary_physician  = VALUES(primary_physician),
                    primary_hospital   = VALUES(primary_hospital),
                    insurance          = VALUES(insurance),
                    dnr                = VALUES(dnr),
                    notes              = VALUES(notes),
                    treatment_log      = VALUES(treatment_log)
            """, (
                person_id,
                medical.get("blood_type"),
                json.dumps(medical.get("allergies", [])),
                json.dumps(medical.get("medications", [])),
                json.dumps(medical.get("conditions", [])),
                json.dumps(medical.get("emergency_contacts", [])),
                medical.get("primary_physician"),
                medical.get("primary_hospital"),
                medical.get("insurance"),
                int(bool(medical.get("dnr", False))),
                medical.get("notes"),
                medical.get("treatment_log"),
            ))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# System users operations
# ---------------------------------------------------------------------------

def load_all_users() -> dict:
    """Return users_db dict: {user_id: {id, username, password_hash, role, created_at}}"""
    conn = get_conn()
    result: dict = {}
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM system_users")
            for row in cur.fetchall():
                result[row["user_id"]] = {
                    "id":            row["user_id"],
                    "username":      row["username"],
                    "password_hash": row["password_hash"],
                    "role":          row["role"],
                    "created_at":    row["created_at"].isoformat() if isinstance(row["created_at"], datetime) else row["created_at"],
                }
    finally:
        conn.close()
    log.info("Loaded %d system users from MySQL", len(result))
    return result


def save_user(user_id: str, username: str, password_hash: str, role: str, created_at: str) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO system_users (user_id, username, password_hash, role, created_at)
                VALUES (%s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    username      = VALUES(username),
                    password_hash = VALUES(password_hash),
                    role          = VALUES(role)
            """, (user_id, username, password_hash, role, created_at))
        conn.commit()
    finally:
        conn.close()


def delete_user(user_id: str) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM system_users WHERE user_id = %s", (user_id,))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Audit log operations
# ---------------------------------------------------------------------------

def _hash_id(value: str | None) -> str | None:
    if not value:
        return None
    return hashlib.sha256(value.encode()).hexdigest()[:16]


def append_audit_log(entry: dict) -> None:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO audit_log
                    (log_id, timestamp, action, result, confidence,
                     subject_id_hash, subject_name_hash, minutiae_count, details,
                     performed_by)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE log_id = log_id
            """, (
                entry.get("id"),
                entry.get("timestamp"),
                entry.get("action"),
                entry.get("result"),
                entry.get("confidence"),
                _hash_id(entry.get("subject_id")),
                entry.get("subject_name_hash"),
                entry.get("minutiae_count"),
                entry.get("details"),
                entry.get("performed_by"),
            ))
        conn.commit()
    except Exception as e:
        log.warning("Could not write audit log entry to MySQL: %s", e)
    finally:
        conn.close()


def load_audit_log(limit: int = 500) -> list:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT a.*, u.username AS performed_by_username
                FROM audit_log a
                LEFT JOIN system_users u ON a.performed_by = u.user_id
                ORDER BY a.timestamp DESC
                LIMIT %s
            """, (limit,))
            rows = cur.fetchall()
        result = []
        for row in rows:
            result.append({
                "id":                    row["log_id"],
                "timestamp":             row["timestamp"].isoformat() if isinstance(row["timestamp"], datetime) else row["timestamp"],
                "action":                row["action"],
                "result":                row["result"],
                "confidence":            row["confidence"],
                "subject_id":            row.get("subject_id_hash"),
                "subject_name_hash":     row["subject_name_hash"],
                "minutiae_count":        row["minutiae_count"],
                "details":               row["details"],
                "performed_by":          row.get("performed_by"),
                "performed_by_username": row.get("performed_by_username"),
            })
        return result
    finally:
        conn.close()
