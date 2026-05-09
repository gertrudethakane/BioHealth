# Quality Assessment Utilities for Fingerprint Images

import cv2
import numpy as np
from typing import Dict, Any, Tuple


def assess_fingerprint_quality(
    img_path: str, min_quality: float = 30
) -> Dict[str, Any]:
    """
    Score fingerprint image quality based on multiple metrics.

    Quality is assessed using three key metrics:
    1. Contrast: Measures ridge/valley differentiation (standard deviation)
    2. Entropy: Measures information content (Shannon entropy)
    3. Ridge Density: Measures proportion of edge pixels indicating clear ridges

    Args:
        img_path (str): Path to fingerprint image file
        min_quality (float): Minimum acceptable quality score (0-100). Default: 30

    Returns:
        dict: Contains:
            - quality_score (float): 0-100 quality score
            - passes_threshold (bool): Whether image meets minimum quality
            - contrast (float): Normalized contrast metric
            - entropy (float): Normalized entropy metric
            - ridge_density (float): Proportion of ridge pixels (0-1)
            - reason (str): Pass/fail explanation

    Example:
        >>> result = assess_fingerprint_quality("fingerprint.jpg")
        >>> if result["passes_threshold"]:
        ...     print(f"Good quality: {result['quality_score']:.1f}/100")
        ... else:
        ...     print(f"Poor quality: {result['reason']}")
    """
    try:
        # Load image in grayscale
        img = cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)
        if img is None:
            return {
                "quality_score": 0,
                "passes_threshold": False,
                "contrast": 0,
                "entropy": 0,
                "ridge_density": 0,
                "reason": "Failed to read image",
            }

        # === METRIC 1: Contrast ===
        # Standard deviation of pixel intensities
        # Higher contrast = better ridge/valley differentiation
        contrast = float(img.std())

        # === METRIC 2: Entropy ===
        # Shannon entropy over the intensity histogram (0–8 bits max).
        # The old per-pixel sum was not Shannon entropy; this is correct.
        hist = cv2.calcHist([img], [0], None, [256], [0, 256]).flatten()
        hist_norm = hist / (hist.sum() + 1e-10)
        entropy = float(-np.sum(hist_norm * np.log2(hist_norm + 1e-10)) / 8.0)  # normalised 0-1

        # === METRIC 3: Ridge Clarity ===
        # Proportion of edge pixels detected via Canny edge detection
        # Higher density suggests clearer ridge patterns
        edges = cv2.Canny(img, 50, 150)
        ridge_density = float(np.sum(edges > 0) / edges.size)

        # === QUALITY SCORE CALCULATION ===
        # Normalize each metric to 0-100 scale
        normalized_contrast = min(100, contrast / 50 * 100)  # Peak around std=50
        normalized_entropy = entropy * 100  # Entropy already 0-1
        normalized_ridge = ridge_density * 100  # Ridge density already 0-1

        # Weighted combination (40% contrast, 30% entropy, 30% ridge clarity)
        # This weighting prioritizes contrast while balancing information content
        quality_score = (
            normalized_contrast * 0.4 + normalized_entropy * 0.3 + normalized_ridge * 0.3
        )
        quality_score = min(100, quality_score)

        passes = quality_score >= min_quality

        return {
            "quality_score": quality_score,
            "passes_threshold": passes,
            "contrast": contrast,
            "entropy": entropy,
            "ridge_density": ridge_density,
            "reason": "Pass"
            if passes
            else f"Quality score {quality_score:.1f} below threshold {min_quality}",
        }

    except Exception as e:
        return {
            "quality_score": 0,
            "passes_threshold": False,
            "contrast": 0,
            "entropy": 0,
            "ridge_density": 0,
            "reason": f"Error: {str(e)}",
        }


def batch_assess_quality(
    image_paths: list, min_quality: float = 30
) -> Tuple[list, list]:
    """
    Assess quality for multiple fingerprint images.

    Args:
        image_paths (list): List of file paths to assess
        min_quality (float): Minimum acceptable quality score

    Returns:
        tuple: (passed_images, failed_images)
            - passed_images: List of dicts with path and quality info
            - failed_images: List of dicts with path and failure reason
    """
    passed = []
    failed = []

    for img_path in image_paths:
        result = assess_fingerprint_quality(img_path, min_quality)
        if result["passes_threshold"]:
            passed.append({"path": img_path, **result})
        else:
            failed.append({"path": img_path, **result})

    return passed, failed


def get_quality_report(quality_results: list) -> Dict[str, Any]:
    """
    Generate summary statistics from quality assessment results.

    Args:
        quality_results (list): List of quality assessment result dicts

    Returns:
        dict: Summary statistics including mean, min, max scores
    """
    if not quality_results:
        return {
            "count": 0,
            "mean_quality": 0,
            "min_quality": 0,
            "max_quality": 0,
            "passed_threshold": 0,
            "failed_threshold": 0,
        }

    scores = [r["quality_score"] for r in quality_results]
    passed = sum(1 for r in quality_results if r["passes_threshold"])

    return {
        "count": len(quality_results),
        "mean_quality": float(np.mean(scores)),
        "median_quality": float(np.median(scores)),
        "min_quality": float(np.min(scores)),
        "max_quality": float(np.max(scores)),
        "std_quality": float(np.std(scores)),
        "passed_threshold": passed,
        "failed_threshold": len(quality_results) - passed,
        "pass_rate": float(passed / len(quality_results) * 100),
    }
