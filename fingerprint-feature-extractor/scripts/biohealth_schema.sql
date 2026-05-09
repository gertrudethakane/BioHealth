-- ============================================================
-- BioHealth — MySQL Schema for XAMPP
-- ============================================================
-- Run this in phpMyAdmin or the MySQL shell:
--   1. Open phpMyAdmin → http://localhost/phpmyadmin
--   2. Click "New" on the left sidebar
--   3. Create database named: biohealth
--   4. Click the "SQL" tab and paste this entire file
--   5. Click "Go"
-- ============================================================

CREATE DATABASE IF NOT EXISTS biohealth
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE biohealth;

-- ── Patients ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS patients (
    person_id    VARCHAR(64)  NOT NULL PRIMARY KEY,
    name         VARCHAR(120) NOT NULL,
    date_of_birth VARCHAR(20),
    gender       VARCHAR(20),
    national_id  VARCHAR(255),
    phone        VARCHAR(255),
    email        VARCHAR(255),
    address      TEXT,
    enrolled_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_name (name),
    INDEX idx_national_id (national_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Fingerprint templates ────────────────────────────────────
-- feature_vector: float32 numpy array stored as raw bytes (LONGBLOB)
-- minutiae_template: JSON list of minutiae dicts from extractor
CREATE TABLE IF NOT EXISTS fingerprints (
    id                 INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
    person_id          VARCHAR(64)  NOT NULL,
    feature_vector     LONGBLOB     NOT NULL,
    minutiae_template  LONGTEXT,
    template_index     INT          NOT NULL DEFAULT 1,
    enrolled_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES patients(person_id) ON DELETE CASCADE,
    INDEX idx_person_id (person_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Medical records ──────────────────────────────────────────
-- Visible to: Admin, Nurse, First Responder (read-only for FR)
-- ailments: JSON array of current diagnoses / active conditions
--   e.g. ["Type 2 Diabetes", "Hypertension", "Asthma"]
-- Nurses and First Responders can read ailments, blood_type, allergies, dnr
-- Only Nurses (and Admin) may write to this table (POST /api/patient/[id]/medical)
CREATE TABLE IF NOT EXISTS medical_records (
    person_id          VARCHAR(64)  NOT NULL PRIMARY KEY,
    blood_type         VARCHAR(10),
    allergies          JSON,
    medications        JSON,
    ailments           JSON,
    emergency_contacts JSON,
    primary_physician  VARCHAR(255),
    primary_hospital   VARCHAR(255),
    insurance          VARCHAR(255),
    dnr                TINYINT(1)   NOT NULL DEFAULT 0,
    notes              TEXT,
    treatment_log      TEXT,
    updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES patients(person_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── System users (auth) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS system_users (
    user_id       VARCHAR(64)  NOT NULL PRIMARY KEY,
    username      VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL DEFAULT 'first_responder',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Audit log ────────────────────────────────────────────────
-- subject_id_hash: SHA-256[:16] of the patient person_id — never stored in plaintext
-- subject_name_hash: SHA-256[:16] of the patient name — PII pseudonymised
-- performed_by: FK to system_users — which staff member ran this operation
--   ON DELETE SET NULL so audit records survive if an account is deleted
CREATE TABLE IF NOT EXISTS audit_log (
    log_id             VARCHAR(64)  NOT NULL PRIMARY KEY,
    timestamp          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    action             VARCHAR(50),
    result             VARCHAR(50),
    confidence         FLOAT,
    subject_id_hash    VARCHAR(64),
    subject_name_hash  VARCHAR(64),
    minutiae_count     INT,
    details            TEXT,
    performed_by       VARCHAR(64)  NULL,
    FOREIGN KEY (performed_by) REFERENCES system_users(user_id) ON DELETE SET NULL,
    INDEX idx_timestamp (timestamp),
    INDEX idx_action (action),
    INDEX idx_performed_by (performed_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
