# BioHealth Fingerprint System

A biometric patient identification system built for healthcare environments. Patients are enrolled using fingerprint scans and can be identified or verified at the point of care. Medical records are linked automatically on a successful match.

---

## System Overview

The system has three components that work together:

| Component | Technology | Purpose |
|---|---|---|
| **FingerScanApp** | Android / Java / CameraX | Capture fingerprints on a mobile device and upload to server |
| **Flask backend** | Python / Flask / scikit-learn | Biometric processing — enroll, identify, verify, quality check |
| **Web frontend** | Next.js / TypeScript / React | Browser UI for staff — enroll patients, identify, verify, view medical records |

---

## How the pieces connect

The Android app and the web frontend both talk to the same Flask server over HTTP. The Flask server runs the fingerprint algorithms and stores enrolled templates.

- Android app → `POST http://<server-ip>:5000/api/enroll` or `/api/identify`
- Web frontend → Next.js API routes (proxy) → Flask server
- Flask server → MySQL database (patient records) + `.joblib` model files (KNN + LDA)

---

## Project Structure

```
PROJECT MODEL/
├── FingerScanApp/              Android capture and upload app
│   ├── app/src/main/java/…/
│   │   ├── MainActivity.java
│   │   ├── CaptureActivity.java
│   │   ├── GalleryActivity.java
│   │   ├── UploadActivity.java
│   │   └── ApiClient.java
│   └── README.md               Android-specific build instructions
│
└── fingerprint-feature-extractor/   Web app + Python backend
    ├── scripts/                Python backend
    │   ├── server.py           Flask inference server  (port 5000)
    │   ├── extractor.py        Fingerprint feature extraction (128-dim vector)
    │   ├── train_model.py      Train KNN + LDA identification models
    │   ├── encryption.py       AES-256-CBC image encryption
    │   ├── quality_api.py      Quality assessment Flask blueprint
    │   ├── quality_assessment.py
    │   ├── mysql_db.py         MySQL persistence layer
    │   ├── extract_features.py Feature extraction pipeline
    │   └── requirements.txt    Python dependencies
    ├── app/                    Next.js pages and API routes
    ├── components/             React UI components
    ├── tests/                  Python unit tests (69 tests)
    ├── data/models/            Trained .joblib model files
    ├── Makefile                Build, test, and run commands
    └── .env.example            Environment variable reference
```

---

## Quick Start

### 1. Set up the Python backend

```bash
cd fingerprint-feature-extractor
pip install -r scripts/requirements.txt
cp .env.example .env          # fill in DB credentials and secrets
python scripts/server.py      # starts Flask on port 5000
```

### 2. Train the models (first run only)

```bash
python scripts/train_model.py
```

### 3. Start the web frontend

```bash
cd fingerprint-feature-extractor
pnpm install
pnpm dev                      # starts Next.js on port 3000
```

Open `http://localhost:3000` in a browser.

### 4. Build the Android app

Open `FingerScanApp/` in Android Studio, let Gradle sync, then:
- **Build → Build APK** for a file to sideload
- **Run ▶** to install directly on a connected phone

Set the server URL in the app to `http://<your-pc-ip>:5000`. The phone and PC must be on the same Wi-Fi network.

---

## Makefile targets

All commands run from inside `fingerprint-feature-extractor/`.

| Target | What it does |
|---|---|
| `make install` | Install Python + Node dependencies |
| `make server` | Start Flask server (port 5000) |
| `make dev` | Start Next.js dev server (port 3000) |
| `make train` | Train KNN + LDA models |
| `make extract-features` | Run feature extraction pipeline |
| `make test` | Run all 69 unit tests |
| `make test-v` | Run tests with verbose output |
| `make apk` | Build Android debug APK via Gradle |
| `make apk-install` | Build and install APK on connected phone |
| `make clean` | Remove caches and build artefacts |
| `make clean-models` | Delete trained model files |
| `make clean-apk` | Clean Android build outputs |

---

## API Endpoints

All endpoints are served by the Flask server on port 5000.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/enroll` | Enroll a fingerprint image for a patient |
| POST | `/api/identify` | 1:N identification — find who a fingerprint belongs to |
| POST | `/api/verify` | 1:1 verification — confirm a claimed identity |
| POST | `/api/quality/assess` | Check fingerprint image quality before processing |
| GET | `/api/health` | Server health check |
| GET | `/api/metrics` | Model performance metrics |
| GET | `/api/enrolled` | List all enrolled patients |
| GET | `/api/history` | Audit log |
| POST | `/api/encrypt` | AES-256 encrypt a fingerprint image |
| POST | `/api/decrypt` | AES-256 decrypt a fingerprint image |

---

## Identification algorithm

1. Fingerprint image → feature extraction (`extractor.py`) → 128-dimensional vector
2. Vector normalised with `StandardScaler` → reduced with `LDA`
3. `KNN` classifier returns top-5 candidates with confidence scores
4. Enrolled database also searched by L2 distance as a second source
5. Best match wins; medical record loaded automatically if found

---

## Environment variables

Copy `fingerprint-feature-extractor/.env.example` to `.env` and fill in:

| Variable | Description |
|---|---|
| `JWT_SECRET` | Secret key for JWT session tokens |
| `ENCRYPTION_KEY` | 32-byte hex key for AES-256 encryption |
| `DB_HOST / DB_NAME / DB_USER / DB_PASSWORD` | MySQL connection details |
| `FLASK_PORT` | Flask server port (default 5000) |
| `PYTHON_SERVER_URL` | Flask URL used by Next.js (default `http://localhost:5000`) |
| `ADMIN_PASSWORD` | Initial admin account password (first run only) |

---

## Running tests

```bash
cd fingerprint-feature-extractor
make test-v
```

69 unit tests covering the fingerprint extractor algorithms, AES encryption, and server utility functions. No real fingerprint images required — all tests use synthetic data.
