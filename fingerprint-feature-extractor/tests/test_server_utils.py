"""
Unit tests for server.py pure utility functions.

Tests _sanitize_str, _valid_email, and _hash_pii — none of these touch
the database, Flask request context, or loaded models.
"""

import sys
import os

# Must mock mysql_db before importing server so no real DB connection is attempted
from unittest.mock import MagicMock
sys.modules.setdefault("mysql_db", MagicMock())

import server


# ---------------------------------------------------------------------------
# _sanitize_str
# ---------------------------------------------------------------------------

class TestSanitizeStr:
    def test_strips_leading_and_trailing_whitespace(self):
        assert server._sanitize_str("  hello  ", 100) == "hello"

    def test_none_returns_none(self):
        assert server._sanitize_str(None, 100) is None

    def test_whitespace_only_returns_none(self):
        assert server._sanitize_str("   ", 100) is None

    def test_empty_string_returns_none(self):
        assert server._sanitize_str("", 100) is None

    def test_truncates_to_max_len(self):
        assert server._sanitize_str("abcdefgh", 5) == "abcde"

    def test_exactly_max_len_unchanged(self):
        assert server._sanitize_str("hello", 5) == "hello"

    def test_shorter_than_max_len_unchanged(self):
        assert server._sanitize_str("hi", 10) == "hi"

    def test_truncation_before_strip(self):
        # Truncation happens before stripping in the implementation
        # "abcde  "[0:5] = "abcde" → strips to "abcde"
        assert server._sanitize_str("abcde  ", 5) == "abcde"


# ---------------------------------------------------------------------------
# _valid_email
# ---------------------------------------------------------------------------

class TestValidEmail:
    def test_none_is_valid(self):
        # Email is an optional field — None means not supplied
        assert server._valid_email(None) is True

    def test_empty_string_is_valid(self):
        assert server._valid_email("") is True

    def test_standard_email(self):
        assert server._valid_email("user@example.com") is True

    def test_subdomain_email(self):
        assert server._valid_email("user@mail.example.co.uk") is True

    def test_plus_addressing(self):
        assert server._valid_email("user+tag@example.com") is True

    def test_no_at_sign(self):
        assert server._valid_email("notanemail") is False

    def test_missing_domain(self):
        assert server._valid_email("user@") is False

    def test_missing_tld(self):
        assert server._valid_email("user@domain") is False

    def test_spaces_in_email(self):
        assert server._valid_email("user @example.com") is False

    def test_double_at_sign(self):
        assert server._valid_email("user@@example.com") is False


# ---------------------------------------------------------------------------
# _hash_pii
# ---------------------------------------------------------------------------

class TestHashPii:
    def test_none_returns_none(self):
        assert server._hash_pii(None) is None

    def test_returns_string(self):
        assert isinstance(server._hash_pii("John Doe"), str)

    def test_returns_16_characters(self):
        assert len(server._hash_pii("John Doe")) == 16

    def test_is_valid_hex(self):
        result = server._hash_pii("test value")
        int(result, 16)   # raises if not valid hex

    def test_deterministic(self):
        assert server._hash_pii("Alice Smith") == server._hash_pii("Alice Smith")

    def test_different_names_produce_different_hashes(self):
        assert server._hash_pii("Alice") != server._hash_pii("Bob")

    def test_empty_string(self):
        result = server._hash_pii("")
        assert isinstance(result, str)
        assert len(result) == 16
