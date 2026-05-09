import sys
import os

# Make the scripts directory importable in all tests
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))

# Minimum env vars needed to import server.py without errors
os.environ.setdefault("FLASK_ENV", "development")
os.environ.setdefault("ENCRYPTION_KEY", "aa" * 32)   # 32 valid hex bytes
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-unit-tests")
