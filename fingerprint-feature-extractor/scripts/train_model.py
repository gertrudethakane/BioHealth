"""
Model Training Script
=====================
Trains SVM (verification) and KNN (identification) models using
extracted feature vectors.

Usage:
    python scripts/train_model.py
"""

import os
import sys
import json
import numpy as np
from sklearn.svm import SVC
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
from sklearn.model_selection import train_test_split, cross_val_score, StratifiedKFold, GridSearchCV
from sklearn.metrics import (
    classification_report,
    accuracy_score,
    roc_curve,
    confusion_matrix,
)
import joblib


def compute_eer(y_true, y_scores):
    """Compute Equal Error Rate (EER) from true labels and scores."""
    fpr, tpr, thresholds = roc_curve(y_true, y_scores)
    fnr = 1 - tpr

    eer_idx = np.nanargmin(np.abs(fpr - fnr))
    eer = (fpr[eer_idx] + fnr[eer_idx]) / 2
    eer_threshold = thresholds[eer_idx]

    return eer, eer_threshold, fpr, fnr, thresholds


def compute_operating_points(fpr, fnr, thresholds):
    """
    Return FNIR at fixed FPIR operating points used in NIST evaluations.

    FPIR = False Positive Identification Rate = FAR
    FNIR = False Negative Identification Rate = FRR

    Standard operating points: FPIR = 0.1%, 1%, 10%
    """
    operating_points = {}
    for target_fpir in (0.001, 0.01, 0.1):
        # Find the index where FPR first drops to <= target
        candidates = np.where(fpr <= target_fpir)[0]
        if len(candidates) == 0:
            fnir_at_target = 1.0
            thresh_at_target = float(thresholds[0])
        else:
            idx = candidates[-1]   # highest TPR (lowest FNR) at this FPR
            fnir_at_target   = float(fnr[idx])
            thresh_at_target = float(thresholds[idx])
        label = f"FPIR={target_fpir*100:.1f}%"
        operating_points[label] = {
            "fnir":      round(fnir_at_target, 6),
            "threshold": round(thresh_at_target, 6),
        }
    return operating_points


def train_verification_model(data_dir, models_dir):
    """Train SVM verification model on genuine/impostor pairs."""
    print("\n" + "=" * 60)
    print("TRAINING VERIFICATION MODEL (SVM)")
    print("=" * 60)

    pairs_path = os.path.join(data_dir, "pairs_train.npz")
    if not os.path.exists(pairs_path):
        print("  ERROR: pairs_train.npz not found. Run extract_features.py first.")
        return None, None

    try:
        data = np.load(pairs_path)
        X = data["vectors"]
        y = data["labels"]
    except Exception as e:
        print(f"  ERROR: Could not load pairs.npz: {e}")
        return None, None

    print(f"  Total pairs: {len(X)}")
    print(f"  Genuine: {np.sum(y == 1)}, Impostor: {np.sum(y == 0)}")

    # Scale features
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Split
    X_train, X_test, y_train, y_test = train_test_split(
        X_scaled, y, test_size=0.25, random_state=42, stratify=y
    )

    print(f"  Train: {len(X_train)}, Test: {len(X_test)}")

    # Train SVM with tuned hyperparameters for better discrimination
    # Using RBF kernel with gamma='scale' and higher C for better separation
    print("  Training SVM with tuned RBF kernel...")
    print("    - C=100.0 (higher regularization penalty for misclassification)")
    print("    - gamma='scale' (automatic gamma selection)")
    print("    - class_weight='balanced' (handle potential class imbalance)")
    
    svm = SVC(
        kernel="rbf",
        C=100.0,  # Increased from 10.0 for stricter margin
        gamma="scale",  # Automatic gamma: 1/(n_samples*X.var())
        probability=True,
        class_weight="balanced",  # Better handle class imbalance
        random_state=42,
        max_iter=10000,  # Increased iterations for convergence
    )
    svm.fit(X_train, y_train)

    # Evaluate
    y_pred = svm.predict(X_test)
    y_scores = svm.predict_proba(X_test)[:, 1]

    accuracy = accuracy_score(y_test, y_pred)
    print(f"\n  Accuracy: {accuracy:.4f}")
    print(f"\n  Classification Report:")
    print(classification_report(y_test, y_pred, target_names=["Impostor", "Genuine"]))

    # Compute EER
    eer, eer_threshold, fpr, fnr, thresholds = compute_eer(y_test, y_scores)
    print(f"  EER: {eer:.4f} ({eer*100:.2f}%)")
    print(f"  EER Threshold: {eer_threshold:.4f}")

    # Compute FAR/FRR at EER operating point
    eer_idx    = np.nanargmin(np.abs(fpr - fnr))
    far_at_eer = fpr[eer_idx]
    frr_at_eer = fnr[eer_idx]
    print(f"  FAR at EER: {far_at_eer:.4f}")
    print(f"  FRR at EER: {frr_at_eer:.4f}")

    # NIST-style FNIR at fixed FPIR operating points
    op_points = compute_operating_points(fpr, fnr, thresholds)
    print(f"\n  FNIR at fixed FPIR operating points (NIST-style):")
    for label, vals in op_points.items():
        print(f"    {label}: FNIR={vals['fnir']*100:.2f}%  (threshold={vals['threshold']:.4f})")

    # Cross-validation with stratified k-fold
    print(f"\n  Performing 5-Fold Cross-Validation...")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_scores = cross_val_score(svm, X_scaled, y, cv=skf)
    print(f"  5-Fold CV Accuracy: {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")

    # Save
    svm_path = os.path.join(models_dir, "verification_svm.joblib")
    scaler_path = os.path.join(models_dir, "verification_scaler.joblib")
    joblib.dump(svm, svm_path)
    joblib.dump(scaler, scaler_path)
    print(f"\n  Saved SVM: {svm_path}")
    print(f"  Saved Scaler: {scaler_path}")

    cm = confusion_matrix(y_test, y_pred).tolist()

    metrics = {
        "verification": {
            "accuracy":           float(accuracy),
            "eer":                float(eer),
            "eer_threshold":      float(eer_threshold),
            "far_at_eer":         float(far_at_eer),
            "frr_at_eer":         float(frr_at_eer),
            "cv_mean":            float(cv_scores.mean()),
            "cv_std":             float(cv_scores.std()),
            "total_pairs":        int(len(X)),
            "genuine_pairs":      int(np.sum(y == 1)),
            "impostor_pairs":     int(np.sum(y == 0)),
            "feature_vector_dim": int(X.shape[1]),
            "confusion_matrix":   cm,
            "fnir_at_fpir":       op_points,
            "hyperparameters": {
                "C": 100.0, "gamma": "scale",
                "class_weight": "balanced", "kernel": "rbf",
            },
        }
    }

    return svm, metrics


def train_identification_model(data_dir, models_dir):
    """Train KNN identification model on per-subject feature vectors."""
    print("\n" + "=" * 60)
    print("TRAINING IDENTIFICATION MODEL (KNN)")
    print("=" * 60)

    features_path = os.path.join(data_dir, "features_train.npz")
    if not os.path.exists(features_path):
        print("  ERROR: features_train.npz not found. Run extract_features.py first.")
        return None, None

    try:
        data  = np.load(features_path, allow_pickle=True)
        X     = data["vectors"]
        y_raw = data["labels"]
    except Exception as e:
        print(f"  ERROR: Could not load features.npz: {e}")
        return None, None

    # Encode string labels to integers
    le = LabelEncoder()
    y = le.fit_transform(y_raw)

    n_classes = len(le.classes_)
    print(f"  Total samples: {len(X)}")
    print(f"  Total subjects: {n_classes}")

    # Scale features
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # LDA projection: reduces to min(n_classes-1, n_features) discriminative dims
    # This dramatically improves KNN by maximising between-class separation
    n_components = min(n_classes - 1, X_scaled.shape[1])
    lda = LinearDiscriminantAnalysis(n_components=n_components)
    X_lda = lda.fit_transform(X_scaled, y)
    print(f"  LDA: {X_scaled.shape[1]}D -> {X_lda.shape[1]}D "
          f"(explained variance ratio sum: {lda.explained_variance_ratio_.sum():.3f})")

    # Split: 60% train, 15% val (threshold calibration), 25% test
    X_trainval, X_test, y_trainval, y_test = train_test_split(
        X_lda, y, test_size=0.25, random_state=42, stratify=y
    )
    X_train, X_val, y_train, y_val = train_test_split(
        X_trainval, y_trainval, test_size=0.20, random_state=42, stratify=y_trainval
    )

    print(f"  Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    # Grid-search over k, weights, and metric to find the best KNN config
    print("  Grid-searching KNN hyperparameters (k, weights, metric)...")
    param_grid = {
        "n_neighbors": [1, 3, 5, 7, 11],
        "weights":     ["uniform", "distance"],
        "metric":      ["euclidean", "manhattan", "cosine"],
    }
    skf_inner = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    grid = GridSearchCV(
        KNeighborsClassifier(n_jobs=-1),
        param_grid,
        cv=skf_inner,
        scoring="balanced_accuracy",
        n_jobs=-1,
        verbose=0,
    )
    grid.fit(X_train, y_train)
    knn = grid.best_estimator_
    best_params = grid.best_params_
    print(f"  Best params: {best_params}")
    print(f"  Best CV balanced_accuracy: {grid.best_score_:.4f}")

    # Calibrate rejection threshold on val set (not test set — avoids data leak)
    y_proba_val  = knn.predict_proba(X_val)
    max_proba_val = y_proba_val.max(axis=1)
    correct_mask_val = knn.predict(X_val) == y_val
    thresholds_cand = np.sort(np.unique(np.round(max_proba_val, 2)))[::-1]
    rejection_threshold = float(thresholds_cand[-1])
    for t in thresholds_cand:
        above = max_proba_val >= t
        if above.sum() == 0:
            continue
        if correct_mask_val[above].mean() >= 0.80:
            rejection_threshold = float(t)
            break
    print(f"  Suggested rejection threshold (precision>=80%, from val): {rejection_threshold:.4f}")

    # Evaluate - Rank 1
    y_pred = knn.predict(X_test)
    rank1_accuracy = accuracy_score(y_test, y_pred)
    print(f"\n  Rank-1 Accuracy: {rank1_accuracy:.4f}")

    # Rank-5 accuracy
    if hasattr(knn, "predict_proba"):
        y_proba = knn.predict_proba(X_test)
        rank5_correct = 0
        for i in range(len(X_test)):
            top5 = np.argsort(y_proba[i])[::-1][:5]
            if y_test[i] in top5:
                rank5_correct += 1
        rank5_accuracy = rank5_correct / len(X_test)
        print(f"  Rank-5 Accuracy: {rank5_accuracy:.4f}")
    else:
        rank5_accuracy = rank1_accuracy

    # Cross-validation (on LDA-projected data) — at least 3 folds
    n_folds = max(3, min(5, n_classes))
    cv_scores = cross_val_score(
        knn, X_lda, y,
        cv=StratifiedKFold(n_splits=n_folds, shuffle=True, random_state=42),
    )
    print(f"\n  CV Accuracy: {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")

    # Save — also save LDA transformer (needed at inference time)
    knn_path = os.path.join(models_dir, "identification_knn.joblib")
    scaler_path = os.path.join(models_dir, "identification_scaler.joblib")
    lda_path = os.path.join(models_dir, "identification_lda.joblib")
    encoder_path = os.path.join(models_dir, "label_encoder.joblib")
    joblib.dump(knn, knn_path)
    joblib.dump(scaler, scaler_path)
    joblib.dump(lda, lda_path)
    joblib.dump(le, encoder_path)
    print(f"\n  Saved KNN: {knn_path}")
    print(f"  Saved LDA: {lda_path}")
    print(f"  Saved Scaler: {scaler_path}")
    print(f"  Saved LabelEncoder: {encoder_path}")

    id_cm = confusion_matrix(y_test, y_pred).tolist()

    metrics = {
        "identification": {
            "rank1_accuracy":       float(rank1_accuracy),
            "rank5_accuracy":       float(rank5_accuracy),
            "cv_mean":              float(cv_scores.mean()),
            "cv_std":               float(cv_scores.std()),
            "n_subjects":           int(n_classes),
            "total_samples":        int(len(X)),
            "k_neighbors":          int(best_params["n_neighbors"]),
            "hyperparameters":      best_params,
            "rejection_threshold":  round(rejection_threshold, 4),
            "grid_best_cv_score":   round(float(grid.best_score_), 4),
            "lda_components":       int(X_lda.shape[1]),
            "lda_variance_ratio":   round(float(lda.explained_variance_ratio_.sum()), 4),
            "confusion_matrix":     id_cm,
            "n_cv_folds":           n_folds,
        }
    }

    return knn, metrics


def main():
    data_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
    models_dir = os.path.join(data_dir, "models")
    os.makedirs(models_dir, exist_ok=True)

    print("=" * 60)
    print("FINGERPRINT MODEL TRAINING")
    print("=" * 60)

    # Train verification
    svm, ver_metrics = train_verification_model(data_dir, models_dir)

    # Train identification — KNN + LDA
    knn, id_metrics = train_identification_model(data_dir, models_dir)

    # --- Held-out test set evaluation ---
    test_metrics = {}

    ver_test_path = os.path.join(data_dir, "pairs_test.npz")
    if svm and os.path.exists(ver_test_path):
        print("\n" + "=" * 60)
        print("HELD-OUT TEST EVALUATION — VERIFICATION")
        print("=" * 60)
        ver_scaler = joblib.load(os.path.join(models_dir, "verification_scaler.joblib"))
        d = np.load(ver_test_path)
        X_t, y_t = ver_scaler.transform(d["vectors"]), d["labels"]
        y_pred_t  = svm.predict(X_t)
        y_prob_t  = svm.predict_proba(X_t)[:, 1]
        acc_t     = accuracy_score(y_t, y_pred_t)
        eer_t, eer_thr_t, fpr_t, fnr_t, thr_t = compute_eer(y_t, y_prob_t)
        print(f"  Test Accuracy : {acc_t:.4f}")
        print(f"  Test EER      : {eer_t*100:.2f}%  (threshold={eer_thr_t:.4f})")
        print(classification_report(y_t, y_pred_t, target_names=["Impostor", "Genuine"]))
        test_metrics["verification_test"] = {
            "accuracy": round(float(acc_t), 4),
            "eer":      round(float(eer_t), 4),
        }

    id_test_path = os.path.join(data_dir, "features_test.npz")
    if knn and os.path.exists(id_test_path):
        print("\n" + "=" * 60)
        print("HELD-OUT TEST EVALUATION — IDENTIFICATION")
        print("=" * 60)
        id_scaler = joblib.load(os.path.join(models_dir, "identification_scaler.joblib"))
        id_lda    = joblib.load(os.path.join(models_dir, "identification_lda.joblib"))
        id_le     = joblib.load(os.path.join(models_dir, "label_encoder.joblib"))
        d = np.load(id_test_path, allow_pickle=True)
        X_te, y_te_raw = d["vectors"], d["labels"]
        # Test subjects may not appear in training — evaluate only known classes
        known_mask = np.isin(y_te_raw, id_le.classes_)
        if known_mask.sum() == 0:
            print("  NOTE: Test subjects are entirely unseen (open-set scenario).")
            print("        Rank-1 accuracy cannot be computed — test set is disjoint from training.")
        else:
            X_te_k = id_scaler.transform(X_te[known_mask])
            X_te_k = id_lda.transform(X_te_k)
            y_te_k = id_le.transform(y_te_raw[known_mask])
            rank1_t = accuracy_score(y_te_k, knn.predict(X_te_k))
            print(f"  Test Rank-1 Accuracy: {rank1_t:.4f}  ({known_mask.sum()} samples, known classes only)")
            test_metrics["identification_test"] = {"rank1_accuracy": round(float(rank1_t), 4)}

    # Save combined metrics
    all_metrics = {}
    if ver_metrics:
        all_metrics.update(ver_metrics)
    if id_metrics:
        all_metrics.update(id_metrics)
    all_metrics.update(test_metrics)

    metrics_path = os.path.join(models_dir, "metrics.json")
    with open(metrics_path, "w") as f:
        json.dump(all_metrics, f, indent=2)
    print(f"\n  Saved metrics: {metrics_path}")

    print("\n" + "=" * 60)
    print("TRAINING COMPLETE")
    print("=" * 60)
    print(f"\nNext step: Run  python scripts/server.py")


if __name__ == "__main__":
    main()
