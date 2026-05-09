"""
Unit tests for OptimizedExtractor algorithms.

Covers: crossing number, neighbour lookup, spurious filtering,
false-minutiae removal, feature vector assembly, and image processing steps.
No real fingerprint images are required — synthetic numpy arrays are used.
"""

import numpy as np
import pytest
from extractor import OptimizedExtractor


@pytest.fixture(scope="module")
def ex():
    return OptimizedExtractor()


# ---------------------------------------------------------------------------
# crossing_number
# ---------------------------------------------------------------------------

class TestCrossingNumber:
    def test_isolated_point(self, ex):
        assert ex.crossing_number([0] * 8) == 0.0

    def test_ridge_ending(self, ex):
        # One branch → CN = 1
        assert ex.crossing_number([1, 0, 0, 0, 0, 0, 0, 0]) == 1.0

    def test_ridge_continuing(self, ex):
        # Two branches (normal line pixel) → CN = 2
        assert ex.crossing_number([1, 0, 0, 0, 1, 0, 0, 0]) == 2.0

    def test_bifurcation(self, ex):
        # Three branches → CN = 3
        assert ex.crossing_number([1, 0, 1, 0, 1, 0, 0, 0]) == 3.0


# ---------------------------------------------------------------------------
# get_8_neighbors
# ---------------------------------------------------------------------------

class TestGet8Neighbors:
    def test_returns_eight_values(self, ex):
        img = np.zeros((10, 10), dtype=np.uint8)
        assert len(ex.get_8_neighbors(img, 5, 5)) == 8

    def test_detects_set_neighbors(self, ex):
        img = np.zeros((10, 10), dtype=np.uint8)
        img[4, 5] = 1   # (row-1, col) — index 0 in neighbor list
        img[5, 6] = 1   # (row, col+1) — index 2
        vals = ex.get_8_neighbors(img, 5, 5)
        assert vals[0] == 1
        assert vals[2] == 1
        assert vals[1] == 0

    def test_out_of_bounds_returns_zero(self, ex):
        img = np.zeros((10, 10), dtype=np.uint8)
        # Corner pixel — several neighbours are outside the image
        vals = ex.get_8_neighbors(img, 0, 0)
        assert all(v == 0 for v in vals)


# ---------------------------------------------------------------------------
# filter_spurious
# ---------------------------------------------------------------------------

class TestFilterSpurious:
    def test_empty_input(self, ex):
        skel = np.zeros((50, 50), dtype=np.uint8)
        assert ex.filter_spurious([], skel) == []

    def test_removes_border_points(self, ex):
        skel = np.zeros((50, 50), dtype=np.uint8)
        # x=5, y=5 is inside the default border_margin=10 → removed
        m = [{"x": 5, "y": 5, "type": "ending", "angle": 0.0}]
        assert ex.filter_spurious(m, skel) == []

    def test_keeps_interior_point(self, ex):
        skel = np.zeros((100, 100), dtype=np.uint8)
        m = [{"x": 50, "y": 50, "type": "ending", "angle": 0.0}]
        assert len(ex.filter_spurious(m, skel)) == 1

    def test_deduplicates_close_points(self, ex):
        skel = np.zeros((100, 100), dtype=np.uint8)
        # Distance = 2, below min_dist=8 → only one survives
        m = [
            {"x": 50, "y": 50, "type": "ending", "angle": 0.0},
            {"x": 52, "y": 50, "type": "ending", "angle": 0.0},
        ]
        assert len(ex.filter_spurious(m, skel)) == 1

    def test_keeps_distant_points(self, ex):
        skel = np.zeros((100, 100), dtype=np.uint8)
        m = [
            {"x": 20, "y": 20, "type": "ending", "angle": 0.0},
            {"x": 80, "y": 80, "type": "ending", "angle": 0.0},
        ]
        assert len(ex.filter_spurious(m, skel)) == 2


# ---------------------------------------------------------------------------
# remove_false_minutiae
# ---------------------------------------------------------------------------

class TestRemoveFalseMinutiae:
    def test_empty_input(self, ex):
        skel = np.zeros((50, 50), dtype=np.uint8)
        assert ex.remove_false_minutiae([], skel) == []

    def test_removes_spike(self, ex):
        # Ending within 5 pixels of a bifurcation is a spike → removed
        skel = np.zeros((50, 50), dtype=np.uint8)
        m = [
            {"x": 25, "y": 25, "type": "ending",      "angle": 0.0},
            {"x": 27, "y": 27, "type": "bifurcation",  "angle": 0.0},
        ]
        result = ex.remove_false_minutiae(m, skel)
        assert all(p["type"] != "ending" for p in result)

    def test_keeps_distant_ending(self, ex):
        skel = np.zeros((100, 100), dtype=np.uint8)
        # Give the bifurcation 3 skeleton neighbours so it passes the H-break check
        skel[79, 80] = 1
        skel[81, 80] = 1
        skel[80, 81] = 1
        m = [
            {"x": 20, "y": 20, "type": "ending",      "angle": 0.0},
            {"x": 80, "y": 80, "type": "bifurcation",  "angle": 0.0},
        ]
        result = ex.remove_false_minutiae(m, skel)
        assert len(result) == 2

    def test_removes_h_break(self, ex):
        # Bifurcation with fewer than 2 skeleton neighbours is an H-break → removed
        skel = np.zeros((50, 50), dtype=np.uint8)
        # No skeleton pixels around (25,25) so neighbour sum < 2
        m = [{"x": 25, "y": 25, "type": "bifurcation", "angle": 0.0}]
        result = ex.remove_false_minutiae(m, skel)
        assert result == []


# ---------------------------------------------------------------------------
# fingerprint_to_vector
# ---------------------------------------------------------------------------

_SAMPLE_MINUTIAE = [
    {"x": 50, "y": 50,  "type": "ending",      "angle":  45.0},
    {"x": 80, "y": 80,  "type": "bifurcation", "angle": -30.0},
    {"x": 100, "y": 60, "type": "ending",      "angle":  90.0},
    {"x": 60,  "y": 40, "type": "bifurcation", "angle":   0.0},
]

class TestFingerprintToVector:
    def test_empty_minutiae_returns_zero_vector(self, ex):
        v = ex.fingerprint_to_vector({"minutiae": [], "image_shape": (300, 300)})
        assert v.shape == (128,)
        assert np.all(v == 0)

    def test_output_is_128_dimensions(self, ex):
        v = ex.fingerprint_to_vector({"minutiae": _SAMPLE_MINUTIAE, "image_shape": (300, 300)})
        assert v.shape == (128,)

    def test_output_dtype_is_float32(self, ex):
        v = ex.fingerprint_to_vector({"minutiae": _SAMPLE_MINUTIAE, "image_shape": (300, 300)})
        assert v.dtype == np.float32

    def test_deterministic(self, ex):
        features = {"minutiae": _SAMPLE_MINUTIAE, "image_shape": (300, 300)}
        np.testing.assert_array_equal(
            ex.fingerprint_to_vector(features),
            ex.fingerprint_to_vector(features),
        )

    def test_no_image_shape_does_not_raise(self, ex):
        v = ex.fingerprint_to_vector({"minutiae": _SAMPLE_MINUTIAE, "image_shape": None})
        assert v.shape == (128,)

    def test_different_inputs_produce_different_vectors(self, ex):
        v1 = ex.fingerprint_to_vector({"minutiae": _SAMPLE_MINUTIAE, "image_shape": (300, 300)})
        other = [
            {"x": 10, "y": 10,   "type": "bifurcation", "angle": 180.0},
            {"x": 200, "y": 200, "type": "ending",      "angle":   0.0},
            {"x": 150, "y": 150, "type": "ending",      "angle": -90.0},
        ]
        v2 = ex.fingerprint_to_vector({"minutiae": other, "image_shape": (300, 300)})
        assert not np.allclose(v1, v2)

    def test_single_minutia_does_not_raise(self, ex):
        m = [{"x": 50, "y": 50, "type": "ending", "angle": 0.0}]
        v = ex.fingerprint_to_vector({"minutiae": m, "image_shape": (300, 300)})
        assert v.shape == (128,)


# ---------------------------------------------------------------------------
# Image processing steps
# ---------------------------------------------------------------------------

class TestImageProcessing:
    def test_adaptive_binarize_output_is_binary(self, ex):
        img = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        result = ex.adaptive_binarize(img)
        assert result.shape == img.shape
        assert set(np.unique(result)).issubset({0, 255})

    def test_thin_image_output_is_binary(self, ex):
        img = np.zeros((60, 60), dtype=np.uint8)
        img[25:35, 10:50] = 255    # thick horizontal bar
        skel = ex.thin_image(img)
        assert set(np.unique(skel)).issubset({0, 1})

    def test_enhance_contrast_preserves_shape(self, ex):
        img = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        result = ex.enhance_contrast_clahe(img)
        assert result.shape == img.shape
        assert result.dtype == np.uint8
