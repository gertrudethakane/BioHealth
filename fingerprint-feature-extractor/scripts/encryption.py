"""
AES-256 Encryption Manager
===========================
Handles AES-256-CBC encryption/decryption for fingerprint images.

Uses PKCS7 padding and random IV per image.
"""

import os
import warnings
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding
import logging

log = logging.getLogger("biohealth")


class EncryptionManager:
    """
    Manages AES-256-CBC encryption/decryption for images.
    
    Key points:
    - Uses 256-bit (32-byte) key
    - Uses random 128-bit (16-byte) IV per encryption
    - PKCS7 padding is used
    - Each image encrypted independently
    """
    
    def __init__(self, key: bytes | None = None):
        """
        Initialize encryption manager.

        Key resolution order:
          1. `key` argument (bytes)
          2. ENCRYPTION_KEY env var — hex-encoded 32 bytes (preferred for production)
          3. ENCRYPTION_KEY_FILE env var — path to a binary 32-byte key file
          4. File fallback (data/encryption.key) — only when FLASK_ENV=development
             emits a loud warning if used
        """
        if key is not None:
            if len(key) != 32:
                raise ValueError("Key must be exactly 32 bytes for AES-256")
            self.key = key
            return

        # 1. Hex env var
        hex_key = os.environ.get("ENCRYPTION_KEY", "")
        if hex_key:
            try:
                decoded = bytes.fromhex(hex_key)
            except ValueError:
                raise ValueError("ENCRYPTION_KEY env var is not valid hex")
            if len(decoded) != 32:
                raise ValueError(f"ENCRYPTION_KEY must be 32 bytes hex (64 hex chars), got {len(decoded)}")
            self.key = decoded
            log.info("Loaded encryption key from ENCRYPTION_KEY env var")
            return

        # 2. Key file path from env
        key_file_env = os.environ.get("ENCRYPTION_KEY_FILE", "")
        if key_file_env:
            self.load_key_from_file(key_file_env)
            return

        # 3. File fallback — development only
        if os.environ.get("FLASK_ENV") != "development":
            raise RuntimeError(
                "No encryption key configured. Set ENCRYPTION_KEY (hex) or "
                "ENCRYPTION_KEY_FILE env var. File fallback is only allowed when "
                "FLASK_ENV=development."
            )

        default_key_path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "..", "data", "encryption.key"
        )
        log.warning(
            "WARNING: Using file-based encryption key at %s. "
            "This is insecure — set ENCRYPTION_KEY or ENCRYPTION_KEY_FILE for production.",
            default_key_path,
        )
        if os.path.exists(default_key_path):
            self.load_key_from_file(default_key_path)
        else:
            self.key = os.urandom(32)
            try:
                self.save_key_to_file(default_key_path)
                log.info("Generated and saved new encryption key to %s", default_key_path)
            except Exception as e:
                log.error("Could not persist encryption key: %s — data will be unreadable after restart", e)
    
    def encrypt(self, plaintext: bytes) -> tuple[bytes, bytes]:
        """
        Encrypt plaintext using AES-256-CBC.
        
        Args:
            plaintext: Raw image data as bytes
        
        Returns:
            (ciphertext, iv) where ciphertext is encrypted data with PKCS7 padding
        """
        try:
            # Generate random IV
            iv = os.urandom(16)  # 128-bit IV
            
            # Apply PKCS7 padding
            padder = padding.PKCS7(128).padder()
            padded_data = padder.update(plaintext) + padder.finalize()
            
            # Encrypt
            cipher = Cipher(
                algorithms.AES(self.key),
                modes.CBC(iv),
                backend=default_backend()
            )
            encryptor = cipher.encryptor()
            ciphertext = encryptor.update(padded_data) + encryptor.finalize()
            
            log.debug(f"Encrypted: plaintext={len(plaintext)} bytes → ciphertext={len(ciphertext)} bytes")
            return ciphertext, iv
        
        except Exception as e:
            log.error(f"Encryption failed: {e}")
            raise
    
    def decrypt(self, ciphertext: bytes, iv: bytes) -> bytes:
        """
        Decrypt ciphertext using AES-256-CBC.
        
        Args:
            ciphertext: Encrypted data (without IV, passed separately)
            iv: Initialization vector used during encryption
        
        Returns:
            Decrypted plaintext (with PKCS7 padding removed)
        """
        try:
            # Decrypt
            cipher = Cipher(
                algorithms.AES(self.key),
                modes.CBC(iv),
                backend=default_backend()
            )
            decryptor = cipher.decryptor()
            padded_plaintext = decryptor.update(ciphertext) + decryptor.finalize()
            
            # Remove PKCS7 padding
            unpadder = padding.PKCS7(128).unpadder()
            plaintext = unpadder.update(padded_plaintext) + unpadder.finalize()
            
            log.debug(f"Decrypted: ciphertext={len(ciphertext)} bytes → plaintext={len(plaintext)} bytes")
            return plaintext
        
        except Exception as e:
            log.error(f"Decryption failed: {e}")
            raise
    
    def load_key_from_file(self, key_path: str) -> None:
        """
        Load encryption key from a file (for production use).
        
        Args:
            key_path: Path to file containing 32 bytes of key material
        """
        try:
            with open(key_path, "rb") as f:
                key = f.read()
            if len(key) != 32:
                raise ValueError(f"Key file must be exactly 32 bytes, got {len(key)}")
            self.key = key
            log.info("Loaded encryption key from file")
        except Exception as e:
            log.error(f"Failed to load key from {key_path}: {e}")
            raise
    
    def save_key_to_file(self, key_path: str) -> None:
        """
        Save the current encryption key to a file.
        
        WARNING: This should only be used in development/testing.
        In production, use a Key Management Service (KMS) or Vault.
        
        Args:
            key_path: Path where to save the key
        """
        try:
            with open(key_path, "wb") as f:
                f.write(self.key)
            os.chmod(key_path, 0o600)  # Read/write for owner only
            log.info(f"Saved encryption key to {key_path} (600 permissions)")
        except Exception as e:
            log.error(f"Failed to save key to {key_path}: {e}")
            raise


# Keep old class for backwards compatibility
class FingerprintEncryption(EncryptionManager):
    """Deprecated: Use EncryptionManager instead."""
    def __init__(self, *args, **kwargs):
        warnings.warn(
            "FingerprintEncryption is deprecated, use EncryptionManager instead",
            DeprecationWarning,
            stacklevel=2,
        )
        super().__init__(*args, **kwargs)


if __name__ == "__main__":
    logging.basicConfig(level=logging.DEBUG)
    
    # Create manager
    manager = EncryptionManager()
    print(f"Key (hex): {manager.key.hex()}")
    
    # Encrypt sample data
    sample_data = b"This is a test fingerprint image" * 1000
    encrypted, iv = manager.encrypt(sample_data)
    print(f"Encrypted: {len(sample_data)} → {len(encrypted)} bytes (IV: {len(iv)} bytes)")
    
    # Decrypt
    decrypted = manager.decrypt(encrypted, iv)
    print(f"Decrypted: {len(encrypted)} → {len(decrypted)} bytes")
    
    # Verify
    assert decrypted == sample_data, "Encryption/decryption failed!"
    print("✓ Encryption/decryption successful")
