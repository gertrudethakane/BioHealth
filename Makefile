# ============================================================
# BioHealth Fingerprint System — Project Makefile
# ============================================================
# Components:
#   fingerprint-feature-extractor/   Next.js frontend + Flask backend
#   ../FingerScanApp/                Android capture & upload app
#
# Prerequisites: make (Git Bash / GnuWin32), Python 3.x, pnpm,
#                Android Studio (for apk targets)
#
# Override PYTHON to point at your venv interpreter, e.g.:
#   make test PYTHON="c:/Users/rampu/OneDrive/Desktop/PROJECT MODEL/.venv/Scripts/python.exe"

PYTHON      ?= python
PIP         := $(PYTHON) -m pip
PYTEST      := $(PYTHON) -m pytest

SCRIPTS     := scripts
TESTS       := tests
MODELS      := data/models
ANDROID_DIR := ../FingerScanApp

# Gradle wrapper (Windows uses gradlew.bat, Unix uses ./gradlew)
ifeq ($(OS),Windows_NT)
  GRADLEW := $(ANDROID_DIR)/gradlew.bat
else
  GRADLEW := $(ANDROID_DIR)/gradlew
endif

.PHONY: help \
        install install-py install-js \
        test test-v test-report \
        server dev \
        train extract-features \
        apk apk-install apk-open \
        clean clean-cache clean-models clean-apk

# ------------------------------------------------------------
# Default: print available targets
# ------------------------------------------------------------
help:
	@echo ""
	@echo "  BioHealth Fingerprint System — available make targets"
	@echo "  -------------------------------------------------------"
	@echo "  Backend / Frontend"
	@echo "    install          Install Python + Node dependencies"
	@echo "    install-py       Install Python dependencies only"
	@echo "    install-js       Install Node.js dependencies (pnpm)"
	@echo ""
	@echo "    server           Start Flask inference server  (port 5000)"
	@echo "    dev              Start Next.js dev server      (port 3000)"
	@echo ""
	@echo "    train            Train KNN + LDA identification models"
	@echo "    extract-features Extract features from fingerprint images"
	@echo ""
	@echo "    test             Run unit tests (quiet)"
	@echo "    test-v           Run unit tests (verbose)"
	@echo "    test-report      Run tests and save to tests/test_results.txt"
	@echo ""
	@echo "  Android (FingerScanApp)"
	@echo "    apk              Build debug APK"
	@echo "    apk-install      Build debug APK and install on connected device"
	@echo "    apk-open         Open APK output folder in file explorer"
	@echo ""
	@echo "  Clean"
	@echo "    clean            Remove caches and Next.js build artefacts"
	@echo "    clean-cache      Remove __pycache__ and .pytest_cache only"
	@echo "    clean-models     Delete trained .joblib model files"
	@echo "    clean-apk        Delete Android build outputs"
	@echo ""
	@echo "  Override Python:  make <target> PYTHON=path/to/python"
	@echo ""

# ------------------------------------------------------------
# Install
# ------------------------------------------------------------
install: install-py install-js

install-py:
	$(PIP) install --upgrade pip
	$(PIP) install -r $(SCRIPTS)/requirements.txt

install-js:
	pnpm install

# ------------------------------------------------------------
# Tests
# ------------------------------------------------------------
test:
	$(PYTEST) $(TESTS)/

test-v:
	$(PYTEST) $(TESTS)/ -v

test-report:
	$(PYTEST) $(TESTS)/ -v 2>&1 | tee $(TESTS)/test_results.txt

# ------------------------------------------------------------
# Run servers
# ------------------------------------------------------------
server:
	$(PYTHON) $(SCRIPTS)/server.py

dev:
	pnpm dev

# ------------------------------------------------------------
# Model pipeline
# ------------------------------------------------------------
extract-features:
	$(PYTHON) $(SCRIPTS)/extract_features.py

train:
	$(PYTHON) $(SCRIPTS)/train_model.py

# ------------------------------------------------------------
# Android APK
# ------------------------------------------------------------
apk:
	cd $(ANDROID_DIR) && $(GRADLEW) assembleDebug
	@echo ""
	@echo "  APK: $(ANDROID_DIR)/app/build/outputs/apk/debug/app-debug.apk"
	@echo ""

apk-install:
	cd $(ANDROID_DIR) && $(GRADLEW) installDebug
	@echo "Installed on connected device."

apk-open:
	explorer "$(ANDROID_DIR)\app\build\outputs\apk\debug" 2>/dev/null || \
	  open "$(ANDROID_DIR)/app/build/outputs/apk/debug" 2>/dev/null || true

# ------------------------------------------------------------
# Clean
# ------------------------------------------------------------
clean: clean-cache
	rm -rf .next node_modules/.cache

clean-cache:
	find . -type d -name __pycache__ -not -path "./.venv/*" | xargs rm -rf 2>/dev/null; true
	rm -rf .pytest_cache $(TESTS)/__pycache__ $(SCRIPTS)/__pycache__

clean-models:
	rm -f $(MODELS)/identification_knn.joblib \
	      $(MODELS)/identification_lda.joblib \
	      $(MODELS)/identification_scaler.joblib \
	      $(MODELS)/label_encoder.joblib \
	      $(MODELS)/verification_svm.joblib \
	      $(MODELS)/verification_scaler.joblib \
	      $(MODELS)/metrics.json

clean-apk:
	cd $(ANDROID_DIR) && $(GRADLEW) clean
