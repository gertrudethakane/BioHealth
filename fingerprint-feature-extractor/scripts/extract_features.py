"""
Feature Extraction Script
=========================
Processes all FVC fingerprint images and builds feature datasets
for verification (pair-based) and identification (per-subject).

Usage:
    python scripts/extract_features.py

Expected directory structure:
    data/fvc2000/DB1_B/   (or DB1_A, DB2_A, etc.)
    data/fvc2002/DB1_B/
    data/fvc2004/DB1_B/

FVC naming convention: {subject}_{sample}.tif (e.g., 1_1.tif ... 110_8.tif)
Each subject has 8 impressions.
"""

import os
import sys
import glob
import json
import logging
import random
import numpy as np

# Add parent dir for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extractor import OptimizedExtractor
from quality_assessment import assess_fingerprint_quality

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("extract")


def discover_images(data_dir):
    """Discover all fingerprint images organized by subject."""
    subjects = {}
    extensions = ["*.tif", "*.tiff", "*.bmp", "*.png", "*.jpg", "*.jpeg"]

    search_dirs = []
    # Look for FVC subdirectories
    for fvc_dir in sorted(glob.glob(os.path.join(data_dir, "fvc*"))):
        if os.path.isdir(fvc_dir):
            for sub in sorted(os.listdir(fvc_dir)):
                sub_path = os.path.join(fvc_dir, sub)
                if os.path.isdir(sub_path):
                    search_dirs.append(sub_path)
            # Also check fvc dir directly
            search_dirs.append(fvc_dir)

    # Also check non-fvc subdirectories directly under data_dir (e.g. DB3_B)
    for sub in sorted(os.listdir(data_dir)):
        sub_path = os.path.join(data_dir, sub)
        if os.path.isdir(sub_path) and not sub.lower().startswith("fvc") and sub != "models":
            search_dirs.append(sub_path)

    # Also check data_dir directly
    search_dirs.append(data_dir)

    for search_dir in search_dirs:
        for ext in extensions:
            for img_path in sorted(glob.glob(os.path.join(search_dir, ext))):
                filename = os.path.splitext(os.path.basename(img_path))[0]
                parts = filename.split("_")
                if len(parts) >= 2:
                    try:
                        subject_id = int(parts[0])
                        sample_id = int(parts[1])
                        # Use directory as prefix to avoid collisions across databases
                        db_prefix = os.path.basename(os.path.dirname(img_path))
                        key = f"{db_prefix}_{subject_id}"
                        if key not in subjects:
                            subjects[key] = []
                        subjects[key].append(img_path)
                    except ValueError:
                        continue

    return subjects


def extract_all_features(subjects, extractor, quality_threshold=30):
    """Extract feature vectors for all images, filtering by quality."""
    all_vectors = {}
    all_features = {}
    failed = []
    quality_filtered = []

    total_images = sum(len(v) for v in subjects.values())
    processed = 0

    for subject_id, image_paths in subjects.items():
        for img_path in image_paths:
            processed += 1
            
            # Check image quality first
            quality_result = assess_fingerprint_quality(img_path, min_quality=quality_threshold)
            
            if not quality_result["passes_threshold"]:
                quality_filtered.append({
                    "path": img_path,
                    "quality_score": quality_result["quality_score"],
                    "reason": quality_result["reason"]
                })
                if processed % 10 == 0 or processed == total_images:
                    log.info(
                        "Progress: %d/%d (%.1f%%) — SKIPPED quality=%.1f/100",
                        processed, total_images, 100 * processed / total_images,
                        quality_result["quality_score"],
                    )
                continue
            
            try:
                features, skel, img = extractor.extract_minutiae_from_image(img_path)
                vector = extractor.fingerprint_to_vector(features)

                img_key = img_path
                all_vectors[img_key] = vector
                all_features[img_key] = {
                    "subject":      subject_id,
                    "path":         img_path,
                    "n_minutiae":   features["n_minutiae"],
                    "minutiae":     features["minutiae"],
                    "quality_score": quality_result["quality_score"],
                    "contrast":     quality_result["contrast"],
                    "entropy":      quality_result["entropy"],
                    "ridge_density": quality_result["ridge_density"],
                }

                if processed % 10 == 0 or processed == total_images:
                    log.info(
                        "Progress: %d/%d (%.1f%%) — subject=%s minutiae=%d quality=%.1f/100",
                        processed, total_images, 100 * processed / total_images,
                        subject_id, features["n_minutiae"], quality_result["quality_score"],
                    )
            except Exception as e:
                failed.append((img_path, str(e)))
                log.warning("FAILED: %s — %s", img_path, e)

    return all_vectors, all_features, failed, quality_filtered


def create_pairs(subjects, all_vectors, max_impostor_pairs=None):
    """Create genuine and impostor pairs for verification training."""
    genuine_pairs = []
    impostor_pairs = []

    subject_keys = list(subjects.keys())

    # Genuine pairs: same subject, different impressions
    for subject_id, image_paths in subjects.items():
        valid_paths = [p for p in image_paths if p in all_vectors]
        for i in range(len(valid_paths)):
            for j in range(i + 1, len(valid_paths)):
                v1 = all_vectors[valid_paths[i]]
                v2 = all_vectors[valid_paths[j]]
                diff = np.abs(v1 - v2)
                genuine_pairs.append(diff)

    # Impostor pairs: different subjects
    n_genuine = len(genuine_pairs)
    target_impostor = max_impostor_pairs or n_genuine * 2

    subject_samples = {}
    for subject_id, image_paths in subjects.items():
        valid = [p for p in image_paths if p in all_vectors]
        if valid:
            subject_samples[subject_id] = valid

    subject_list = list(subject_samples.keys())
    impostor_count = 0

    for i in range(len(subject_list)):
        if impostor_count >= target_impostor:
            break
        for j in range(i + 1, len(subject_list)):
            if impostor_count >= target_impostor:
                break
            s1 = subject_samples[subject_list[i]]
            s2 = subject_samples[subject_list[j]]
            # Take first sample from each
            v1 = all_vectors[s1[0]]
            v2 = all_vectors[s2[0]]
            diff = np.abs(v1 - v2)
            impostor_pairs.append(diff)
            impostor_count += 1

    return genuine_pairs, impostor_pairs


def create_gallery(subjects, all_vectors, all_features):
    """
    Create a gallery with one representative vector per subject plus all
    individual per-sample vectors for multi-template best-match search.

    Returns:
        gallery_vectors:     (N, 128) mean vector per subject (for backward compat)
        gallery_labels:      list of N subject IDs
        gallery_minutiae:    list-of-lists: all minutiae per subject
        gallery_all_vectors: object array of length N; each element is a (k, 128)
                             array of all individual sample vectors for that subject
    """
    gallery_vectors     = []
    gallery_labels      = []
    gallery_minutiae    = []
    gallery_all_vectors = []   # new: all per-sample vectors per subject

    for subject_id, image_paths in subjects.items():
        valid = [p for p in image_paths if p in all_vectors]
        if not valid:
            continue

        vectors     = np.array([all_vectors[p] for p in valid])
        mean_vector = vectors.mean(axis=0)
        gallery_vectors.append(mean_vector)
        gallery_labels.append(subject_id)
        gallery_all_vectors.append(vectors)   # shape: (n_samples, 128)

        subject_minutiae = [
            all_features[p]["minutiae"]
            for p in valid
            if all_features.get(p, {}).get("minutiae")
        ]
        gallery_minutiae.append(subject_minutiae)

    # Pack per-subject vector arrays into a NumPy object array for NPZ storage
    all_vecs_arr = np.empty(len(gallery_all_vectors), dtype=object)
    for i, v in enumerate(gallery_all_vectors):
        all_vecs_arr[i] = v

    return np.array(gallery_vectors), gallery_labels, gallery_minutiae, all_vecs_arr


def split_subjects(subjects, test_ratio=0.2, seed=42):
    """Split subject keys into train/test at the subject level (no subject overlap)."""
    keys = sorted(subjects.keys())
    random.seed(seed)
    random.shuffle(keys)
    n_test = max(1, round(len(keys) * test_ratio))
    test_keys  = set(keys[:n_test])
    train_keys = set(keys[n_test:])
    train = {k: subjects[k] for k in train_keys}
    test  = {k: subjects[k] for k in test_keys}
    return train, test


def main():
    data_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
    output_dir = data_dir

    os.makedirs(output_dir, exist_ok=True)

    log.info("=== FINGERPRINT FEATURE EXTRACTION ===")

    log.info("[1/5] Discovering images...")
    subjects = discover_images(data_dir)

    if not subjects:
        log.error("No fingerprint images found in %s", data_dir)
        log.error("Expected structure: data/fvc2002/DB3_B/1_1.tif")
        sys.exit(1)

    total_images = sum(len(v) for v in subjects.values())
    log.info("Found %d subjects with %d total images", len(subjects), total_images)

    # Subject-level train/test split happens BEFORE any extraction so the
    # extractor never sees test subjects during training-set processing.
    train_subjects, test_subjects = split_subjects(subjects, test_ratio=0.2, seed=42)
    log.info("Split: %d train subjects / %d test subjects", len(train_subjects), len(test_subjects))

    extractor = OptimizedExtractor()

    def save_split(split_subjects, split_name, step_label):
        log.info("[%s] Extracting features for %s split...", step_label, split_name)
        all_vectors, all_features, failed, quality_filtered = extract_all_features(
            split_subjects, extractor
        )
        log.info("%s: extracted=%d  failed=%d  quality-filtered=%d",
                 split_name, len(all_vectors), len(failed), len(quality_filtered))

        return all_vectors, all_features, failed, quality_filtered

    def build_and_save_split(split_subjects, split_name, all_vectors, all_features):
        log.info("[*] Building %s npz files...", split_name)

        vectors_list, labels_list, paths_list = [], [], []
        for img_path, vector in all_vectors.items():
            vectors_list.append(vector)
            labels_list.append(all_features[img_path]["subject"])
            paths_list.append(img_path)

        features_path = os.path.join(output_dir, f"features_{split_name}.npz")
        np.savez(features_path,
                 vectors=np.array(vectors_list),
                 labels=np.array(labels_list),
                 paths=np.array(paths_list))
        log.info("  Saved %s features (%d samples): %s", split_name, len(vectors_list), features_path)

        genuine, impostor = create_pairs(split_subjects, all_vectors)
        if genuine and impostor:
            pair_vectors = np.array(genuine + impostor)
            pair_labels  = np.array([1] * len(genuine) + [0] * len(impostor))
            pairs_path   = os.path.join(output_dir, f"pairs_{split_name}.npz")
            np.savez(pairs_path, vectors=pair_vectors, labels=pair_labels)
            log.info("  Saved %s pairs (genuine=%d impostor=%d): %s",
                     split_name, len(genuine), len(impostor), pairs_path)

        gvecs, glabels, gminutiae, gall = create_gallery(split_subjects, all_vectors, all_features)
        gallery_path = os.path.join(output_dir, f"gallery_{split_name}.npz")
        gmin_arr = np.empty(len(gminutiae), dtype=object)
        for i, m in enumerate(gminutiae):
            gmin_arr[i] = m
        np.savez(gallery_path,
                 vectors=gvecs,
                 labels=np.array(glabels),
                 minutiae_templates=gmin_arr,
                 all_vectors=gall)
        log.info("  Saved %s gallery (%d subjects): %s", split_name, len(glabels), gallery_path)

        return len(genuine), len(impostor)

    log.info("[2/5] Extracting train features...")
    train_vectors, train_features, train_failed, train_qf = save_split(train_subjects, "train", "2/5")

    log.info("[3/5] Building train split...")
    train_genuine, train_impostor = build_and_save_split(train_subjects, "train", train_vectors, train_features)

    log.info("[4/5] Extracting + building test split...")
    test_vectors, test_features, test_failed, test_qf = save_split(test_subjects, "test", "4/5")
    build_and_save_split(test_subjects, "test", test_vectors, test_features)

    all_failed = train_failed + test_failed
    all_qf = train_qf + test_qf

    log.info("[5/5] Saving metadata...")
    metadata = {
        "total_subjects":         len(subjects),
        "train_subjects":         len(train_subjects),
        "test_subjects":          len(test_subjects),
        "total_images":           total_images,
        "quality_filtered":       len(all_qf),
        "successful_extractions": len(train_vectors) + len(test_vectors),
        "failed_extractions":     len(all_failed),
        "train_genuine_pairs":    train_genuine,
        "train_impostor_pairs":   train_impostor,
        "feature_vector_dim":     128,
        "quality_threshold":      30,
        "split_seed":             42,
        "test_ratio":             0.2,
        "failed_files":           all_failed[:20],
        "low_quality_files":      all_qf[:10],
    }
    meta_path = os.path.join(output_dir, "extraction_metadata.json")
    with open(meta_path, "w") as f:
        json.dump(metadata, f, indent=2)
    log.info("Saved metadata: %s", meta_path)
    log.info("Extraction complete. Next step: python scripts/train_model.py")


if __name__ == "__main__":
    main()
