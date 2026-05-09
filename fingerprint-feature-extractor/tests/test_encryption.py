"""
Unit tests for EncryptionManager (AES-256-CBC).

Covers: encrypt/decrypt roundtrip, key validation, ciphertext properties,
and decryption failure when key or ciphertext is wrong.
"""

import os
import pytest
from encryption import EncryptionManager

_KEY_A = b"A" * 32
_KEY_B = b"B" * 32


@pytest.fixture
def manager():
    return EncryptionManager(key=_KEY_A)


# ---------------------------------------------------------------------------
# Roundtrip correctness
# ---------------------------------------------------------------------------

class TestRoundtrip:
    def test_basic_data(self, manager):
        data = b"fingerprint image bytes"
        ct, iv = manager.encrypt(data)
        assert manager.decrypt(ct, iv) == data

    def test_empty_plaintext(self, manager):
        ct, iv = manager.encrypt(b"")
        assert manager.decrypt(ct, iv) == b""

    def test_single_byte(self, manager):
        ct, iv = manager.encrypt(b"\x00")
        assert manager.decrypt(ct, iv) == b"\x00"

    def test_exact_block_size(self, manager):
        # 16 bytes — exactly one AES block (padding adds a full extra block)
        data = b"0123456789abcdef"
        assert len(data) == 16
        ct, iv = manager.encrypt(data)
        assert manager.decrypt(ct, iv) == data

    def test_large_data(self, manager):
        data = os.urandom(100_000)
        ct, iv = manager.encrypt(data)
        assert manager.decrypt(ct, iv) == data

    def test_all_byte_values(self, manager):
        data = bytes(range(256)) * 50
        ct, iv = manager.encrypt(data)
        assert manager.decrypt(ct, iv) == data


# ---------------------------------------------------------------------------
# Ciphertext properties
# ---------------------------------------------------------------------------

class TestCiphertextProperties:
    def test_ciphertext_differs_from_plaintext(self, manager):
        data = b"A" * 32
        ct, _ = manager.encrypt(data)
        assert ct != data

    def test_iv_is_16_bytes(self, manager):
        _, iv = manager.encrypt(b"test data")
        assert len(iv) == 16

    def test_ciphertext_length_is_multiple_of_block_size(self, manager):
        ct, _ = manager.encrypt(b"some data")
        assert len(ct) % 16 == 0

    def test_same_plaintext_produces_different_ciphertexts(self, manager):
        # Random IV means encrypting the same plaintext twice gives different output
        data = b"same plaintext"
        ct1, iv1 = manager.encrypt(data)
        ct2, iv2 = manager.encrypt(data)
        assert ct1 != ct2 or iv1 != iv2

    def test_ciphertext_longer_than_plaintext(self, manager):
        data = b"short"
        ct, _ = manager.encrypt(data)
        assert len(ct) > len(data)


# ---------------------------------------------------------------------------
# Key validation
# ---------------------------------------------------------------------------

class TestKeyValidation:
    def test_correct_32_byte_key_accepted(self):
        mgr = EncryptionManager(key=b"K" * 32)
        assert len(mgr.key) == 32

    def test_key_too_short_raises(self):
        with pytest.raises(ValueError):
            EncryptionManager(key=b"short")

    def test_key_too_long_raises(self):
        with pytest.raises(ValueError):
            EncryptionManager(key=b"X" * 33)

    def test_empty_key_raises(self):
        with pytest.raises(ValueError):
            EncryptionManager(key=b"")


# ---------------------------------------------------------------------------
# Decryption failures
# ---------------------------------------------------------------------------

class TestDecryptionFailure:
    def test_wrong_key_raises(self):
        mgr_a = EncryptionManager(key=_KEY_A)
        mgr_b = EncryptionManager(key=_KEY_B)
        ct, iv = mgr_a.encrypt(b"secret data")
        with pytest.raises(Exception):
            mgr_b.decrypt(ct, iv)

    def test_corrupted_last_byte_raises(self, manager):
        ct, iv = manager.encrypt(b"data to corrupt" * 4)
        bad = bytearray(ct)
        bad[-1] ^= 0xFF
        with pytest.raises(Exception):
            manager.decrypt(bytes(bad), iv)

    def test_wrong_iv_raises_or_produces_garbage(self, manager):
        data = b"original data padded nicely here"
        ct, _ = manager.encrypt(data)
        wrong_iv = os.urandom(16)
        # Either raises or gives back something that doesn't match original
        try:
            result = manager.decrypt(ct, wrong_iv)
            assert result != data
        except Exception:
            pass
