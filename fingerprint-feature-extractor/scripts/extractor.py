"""
Optimized fingerprint feature extractor with caching and vectorization.
Based on the user's OptimizedExtractor class with added Timer utility and imports.
"""

import os
import time
import logging
import threading
import cv2
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.distance import pdist
from skimage.morphology import skeletonize

log = logging.getLogger("biohealth")


class Timer:
    """Simple context manager for timing operations."""

    def __init__(self, label="Operation"):
        self.label = label

    def __enter__(self):
        self.start = time.time()
        return self

    def __exit__(self, *args):
        elapsed = time.time() - self.start
        log.debug("[%s] %.3fs", self.label, elapsed)


class OptimizedExtractor:
    """Optimized fingerprint feature extractor with caching and vectorization."""

    # Gabor filter parameters — kept as class-level so kernels are shared
    _GABOR_N_ORIENTATIONS = 8
    _GABOR_KERNEL_SIZE    = 21
    _GABOR_WAVELENGTH     = 8
    _GABOR_SIGMA          = 3

    def __init__(self):
        self.cache      = {}
        self.cache_size = 50
        self._cache_lock = threading.Lock()
        self._gabor_kernels = self._build_gabor_kernels()

    def enhance_contrast_clahe(self, img, clip_limit=2.0, tile_grid_size=(8, 8)):
        """CLAHE enhancement for contrast improvement."""
        clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=tile_grid_size)
        return clahe.apply(img)

    def adaptive_binarize(self, img, block_size=35, c=9):
        """Adaptive thresholding for binarization."""
        if block_size % 2 == 0:
            block_size += 1
        return cv2.adaptiveThreshold(
            img, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, block_size, c
        )

    def thin_image(self, binary_img):
        """Skeletonize binary image."""
        ridges = binary_img == 0
        skeleton = skeletonize(ridges).astype(np.uint8)
        return skeleton

    def get_8_neighbors(self, image, x, y):
        """Get 8-connected neighbors for a pixel."""
        rows, cols = image.shape
        coords = [
            (x - 1, y),
            (x - 1, y + 1),
            (x, y + 1),
            (x + 1, y + 1),
            (x + 1, y),
            (x + 1, y - 1),
            (x, y - 1),
            (x - 1, y - 1),
        ]
        vals = []
        for r, c in coords:
            if 0 <= r < rows and 0 <= c < cols:
                vals.append(1 if image[r, c] else 0)
            else:
                vals.append(0)
        return vals

    def crossing_number(self, neighbors):
        """Calculate crossing number for minutiae classification."""
        s = sum(
            abs(neighbors[i] - neighbors[(i + 1) % len(neighbors)])
            for i in range(len(neighbors))
        )
        return 0.5 * s

    def estimate_minutiae(self, skel):
        """Extract minutiae using vectorized crossing number computation."""
        # Extract all 8 neighbors for interior pixels simultaneously
        n = [
            skel[0:-2, 1:-1],  # (r-1, c)
            skel[0:-2, 2:   ],  # (r-1, c+1)
            skel[1:-1, 2:   ],  # (r,   c+1)
            skel[2:,   2:   ],  # (r+1, c+1)
            skel[2:,   1:-1],  # (r+1, c)
            skel[2:,   0:-2],  # (r+1, c-1)
            skel[1:-1, 0:-2],  # (r,   c-1)
            skel[0:-2, 0:-2],  # (r-1, c-1)
        ]
        cn = np.zeros(skel[1:-1, 1:-1].shape, dtype=np.float32)
        for i in range(8):
            cn += np.abs(n[i].astype(np.float32) - n[(i + 1) % 8].astype(np.float32))
        cn *= 0.5

        ridge_mask = skel[1:-1, 1:-1] > 0
        ending_rows, ending_cols = np.where(ridge_mask & (np.abs(cn - 1.0) < 0.01))
        bifur_rows,  bifur_cols  = np.where(ridge_mask & (np.abs(cn - 3.0) < 0.01))

        minutiae = (
            [{"x": int(r + 1), "y": int(c + 1), "type": "ending",      "cn": 1.0} for r, c in zip(ending_rows, ending_cols)] +
            [{"x": int(r + 1), "y": int(c + 1), "type": "bifurcation", "cn": 3.0} for r, c in zip(bifur_rows,  bifur_cols )]
        )
        return minutiae

    def filter_spurious(self, minutiae, skel, min_dist=8, border_margin=10):
        """Filter spurious minutiae: remove border points then deduplicate with cKDTree."""
        if not minutiae:
            return []
        rows, cols = skel.shape
        candidates = [
            m for m in minutiae
            if (border_margin <= m["x"] < rows - border_margin and
                border_margin <= m["y"] < cols - border_margin)
        ]
        if not candidates:
            return []

        coords = np.array([[m["x"], m["y"]] for m in candidates], dtype=np.float64)
        tree = cKDTree(coords)
        kept = np.ones(len(candidates), dtype=bool)
        for i in range(len(candidates)):
            if not kept[i]:
                continue
            for j in tree.query_ball_point(coords[i], min_dist):
                if j != i and kept[j]:
                    kept[j] = False
        return [m for m, k in zip(candidates, kept) if k]

    def remove_false_minutiae(self, minutiae_points, skeleton):
        """Remove false minutiae: spikes (endings near bifurcations) and H-breaks.

        Border removal is intentionally omitted here — filter_spurious() already
        handles it with a configurable margin before this step is called.
        """
        if len(minutiae_points) == 0:
            return minutiae_points

        endings      = [(i, m) for i, m in enumerate(minutiae_points) if m["type"] == "ending"]
        bifurcations = [(i, m) for i, m in enumerate(minutiae_points) if m["type"] == "bifurcation"]
        skip = set()

        # Rule 1: Spikes — ending within distance 5 of any bifurcation
        if endings and bifurcations:
            bif_coords = np.array([[m["x"], m["y"]] for _, m in bifurcations], dtype=np.float64)
            bif_tree   = cKDTree(bif_coords)
            for i, m in endings:
                if bif_tree.query_ball_point([m["x"], m["y"]], 5):
                    skip.add(i)

        # Rule 2: H-breaks — bifurcation with too few skeleton neighbours
        for i, m in bifurcations:
            if i not in skip and sum(self.get_8_neighbors(skeleton, m["x"], m["y"])) < 2:
                skip.add(i)

        return [m for i, m in enumerate(minutiae_points) if i not in skip]

    def compute_orientation_field(self, image, sigma=5.0):
        """
        Compute per-pixel minutia orientation from the smooth Gabor image.

        Uses raw Sobel gradients (averaged over a Gaussian neighbourhood) on the
        Gabor-enhanced image rather than the noisy skeleton.  Returns a 2-D
        array (same shape as `image`) of gradient-based angles in degrees
        [-180, 180) — spanning the full orientation circle.

        Averaging with a Gaussian before atan2 reduces noise while keeping the
        orientation meaningful at each minutia location.
        """
        # Smooth first to reduce pixel-level noise
        ksize = int(sigma * 6) | 1   # nearest odd integer
        smoothed = cv2.GaussianBlur(image.astype(np.float32), (ksize, ksize), sigma)

        gx = cv2.Sobel(smoothed, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(smoothed, cv2.CV_32F, 0, 1, ksize=3)

        # atan2 in [-pi, pi], converted to degrees
        return np.degrees(np.arctan2(gy, gx))

    def estimate_orientation_field(self, image, block_size=8):
        """Estimate local ridge orientation using Sobel gradients (legacy)."""
        gx = cv2.Sobel(image, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(image, cv2.CV_32F, 0, 1, ksize=3)
        orientation = np.arctan2(gy, gx)
        return orientation

    @staticmethod
    def _build_gabor_kernels(
        n_orientations: int = _GABOR_N_ORIENTATIONS,
        kernel_size:    int = _GABOR_KERNEL_SIZE,
        wavelength:     int = _GABOR_WAVELENGTH,
        sigma:          int = _GABOR_SIGMA,
    ) -> list:
        """Pre-compute Gabor kernels for all orientations (called once at init)."""
        half = kernel_size // 2
        xs, ys = np.meshgrid(
            np.arange(-half, half + 1, dtype=np.float32),
            np.arange(-half, half + 1, dtype=np.float32),
            indexing="ij",
        )
        kernels = []
        for o in range(n_orientations):
            theta     = np.pi * o / n_orientations
            cos_t, sin_t = np.cos(theta), np.sin(theta)
            x_theta   = xs * cos_t + ys * sin_t
            y_theta   = -xs * sin_t + ys * cos_t
            gaussian  = np.exp(-(x_theta**2 + y_theta**2) / (2 * sigma**2))
            kernel    = gaussian * np.cos(2 * np.pi * x_theta / wavelength)
            kernel   /= np.sum(np.abs(kernel)) + 1e-8
            kernels.append(kernel.astype(np.float32))
        return kernels

    def apply_gabor_filter(self, image):
        """Apply pre-computed oriented Gabor filters for ridge enhancement."""
        img_f = image.astype(np.float32)
        responses = [cv2.filter2D(img_f, -1, k) for k in self._gabor_kernels]
        filtered = np.max(responses, axis=0)
        return cv2.normalize(filtered, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)

    def polygon_feature_extraction(self, minutiae_points):
        """Extract polygon-based features from minutiae."""
        if len(minutiae_points) < 3:
            return np.array([])

        coords = np.array([[m["x"], m["y"]] for m in minutiae_points])
        polygon_features = []
        n_neighbors = min(6, len(minutiae_points) - 1)

        if len(coords) > 1:
            tree = cKDTree(coords)
        else:
            return np.array([])

        for i, minutia in enumerate(minutiae_points):
            distances, indices = tree.query([coords[i]], k=n_neighbors + 1)
            distances = distances[0][1:]
            indices = indices[0][1:]

            feature_vector = []
            for dist in distances:
                feature_vector.append(dist)

            while len(feature_vector) < n_neighbors:
                feature_vector.append(0.0)

            if n_neighbors >= 2:
                neighbor_coords = coords[indices]
                ref_point = np.array([minutia["x"], minutia["y"]])

                for j in range(len(neighbor_coords)):
                    for k in range(j + 1, len(neighbor_coords)):
                        v1 = neighbor_coords[j] - ref_point
                        v2 = neighbor_coords[k] - ref_point
                        cos_angle = np.dot(v1, v2) / (
                            np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-8
                        )
                        angle = np.arccos(np.clip(cos_angle, -1, 1))
                        feature_vector.append(angle)

            polygon_features.append(feature_vector)

        return np.array(polygon_features, dtype=np.float32)

    # Feature vector layout (must sum to VECTOR_DIM):
    #   counting(3)            — n_total, n_endings, n_bifurcations (normalized)
    #   distance(8)            — percentile distances between minutiae
    #   angle(8)               — angle histogram bins
    #   nearest-neighbor(9)    — per-minutia NN distance stats (min/mean/max × 3)
    #   type-specific(8)       — ending/bifurcation spatial spread stats
    #   spatial-summary(4)     — centroid x/y, convex hull area, bounding box ratio
    #   orientation-histogram(8) — ridge orientation distribution
    #   zone-features(80)      — 4×4 grid × 5 values per zone (density, angles, etc.)
    #   Total: 3+8+8+9+8+4+8+80 = 128
    # If you change any group, update this comment AND rerun extract_features.py.
    VECTOR_DIM = 128

    def fingerprint_to_vector(self, features, bins=8):
        """Convert fingerprint features to fixed-length vector for ML/classification.

        Feature groups:
        - Global stats (48): counting, distance, angle, NN, type-specific, histogram
        - Zone features (80): 4x4 grid x 5 per-zone stats (count, end/bif ratio,
          circular mean sin/cos angle) using image-relative coordinates for
          consistent spatial alignment across impressions.

        Total: 128 dimensions.
        """
        minutiae    = features["minutiae"]
        image_shape = features.get("image_shape")

        if len(minutiae) == 0:
            return np.zeros(self.VECTOR_DIM, dtype=np.float32)

        angles = np.array([m["angle"] for m in minutiae])
        coords = np.array([[m["x"], m["y"]] for m in minutiae])
        types  = np.array([m["type"] for m in minutiae])

        # === COUNTING FEATURES (3) ===
        # Use density + fractions so values are resolution-independent
        n_total    = len(minutiae)
        n_end      = np.sum(types == "ending")
        n_bif      = np.sum(types == "bifurcation")
        img_area   = float(image_shape[0] * image_shape[1]) if image_shape else 10000.0
        count_density = n_total / img_area
        end_frac      = float(n_end) / (n_total + 1e-8)
        bif_frac      = float(n_bif) / (n_total + 1e-8)

        # === DISTANCE FEATURES (8) ===
        dists = pdist(coords) if len(coords) > 1 else np.array([0.0])

        dist_mean = dists.mean()
        dist_std = dists.std() if len(dists) > 1 else 0
        dist_min = dists.min()
        dist_max = dists.max()
        dist_median = np.median(dists)
        dist_q25 = np.percentile(dists, 25)
        dist_q75 = np.percentile(dists, 75)
        dist_skew = (np.mean(dists) - np.median(dists)) / (dist_std + 1e-8)

        # === ANGLE FEATURES (8) ===
        angle_mean = angles.mean()
        angle_std = angles.std() if len(angles) > 1 else 0
        angle_min = angles.min()
        angle_max = angles.max()
        angle_median = np.median(angles)
        angle_q25 = np.percentile(angles, 25)
        angle_q75 = np.percentile(angles, 75)
        angle_range = angle_max - angle_min

        # === LOCAL NEIGHBORHOOD FEATURES (12) ===
        # For each minutia, compute features based on k nearest neighbors
        k_neighbors = min(5, max(1, len(minutiae) - 1))
        if len(coords) > 1:
            tree = cKDTree(coords)
            nn_distances = []
            nn_angles = []

            for i in range(len(coords)):
                distances, indices = tree.query(coords[i], k=k_neighbors + 1)
                # Skip self (first result)
                distances = distances[1:]
                indices = indices[1:]
                nn_distances.extend(distances)

                # Angle differences to neighbors
                for idx in indices:
                    angle_diff = angles[i] - angles[idx]
                    angle_diff = ((angle_diff + 180) % 360) - 180  # Normalize to [-180, 180]
                    nn_angles.append(angle_diff)

            nn_distances = np.array(nn_distances)
            nn_angles = np.array(nn_angles)

            nn_dist_mean   = nn_distances.mean()
            nn_dist_std    = nn_distances.std()
            nn_dist_min    = nn_distances.min()
            nn_dist_max    = nn_distances.max()
            nn_dist_median = np.median(nn_distances)
            nn_dist_q25    = np.percentile(nn_distances, 25)
            nn_angle_mean  = np.mean(nn_angles)
            nn_angle_std   = np.std(nn_angles)
            nn_angle_max   = np.max(np.abs(nn_angles))
        else:
            nn_dist_mean = nn_dist_std = nn_dist_min = nn_dist_max = nn_dist_median = nn_dist_q25 = 0
            nn_angle_mean = nn_angle_std = nn_angle_max = 0

        # === TYPE-SPECIFIC STATISTICS (8) ===
        if n_end > 0:
            end_coords = coords[types == "ending"]
            end_angles = angles[types == "ending"]
            end_dist_mean = pdist(end_coords).mean() if len(end_coords) > 1 else 0.0
            end_angle_spread = np.std(end_angles)
            end_centroid = end_coords.mean(axis=0)
        else:
            end_dist_mean = end_angle_spread = 0
            end_centroid = None

        if n_bif > 0:
            bif_coords = coords[types == "bifurcation"]
            bif_angles = angles[types == "bifurcation"]
            bif_dist_mean = pdist(bif_coords).mean() if len(bif_coords) > 1 else 0.0
            bif_angle_spread = np.std(bif_angles)
            bif_centroid = bif_coords.mean(axis=0)
        else:
            bif_dist_mean = bif_angle_spread = 0
            bif_centroid = None

        ratio_end_bif = n_end / (n_bif + 1e-8)
        # Normalised type proportions and centroid separation
        end_ratio = n_end / (n_total + 1e-8)
        bif_ratio = n_bif / (n_total + 1e-8)
        if end_centroid is not None and bif_centroid is not None:
            inter_centroid_dist = float(np.linalg.norm(end_centroid - bif_centroid))
        else:
            inter_centroid_dist = 0.0

        # === ORIENTATION HISTOGRAM (8) ===
        hist, _ = np.histogram(angles, bins=bins, range=(-180, 180), density=True)

        # === SPATIAL DISTRIBUTION — global summary (4) ===
        # Divide minutiae bounding box into 3x3 and summarise the distribution
        if len(coords) > 0:
            x_min, x_max = coords[:, 0].min(), coords[:, 0].max()
            y_min, y_max = coords[:, 1].min(), coords[:, 1].max()
            x_range = x_max - x_min if x_max > x_min else 1
            y_range = y_max - y_min if y_max > y_min else 1

            grid_counts = []
            for i in range(3):
                for j in range(3):
                    x_start = x_min + i * x_range / 3
                    x_end   = x_min + (i + 1) * x_range / 3
                    y_start = y_min + j * y_range / 3
                    y_end   = y_min + (j + 1) * y_range / 3
                    count = np.sum(
                        (coords[:, 0] >= x_start) & (coords[:, 0] < x_end) &
                        (coords[:, 1] >= y_start) & (coords[:, 1] < y_end)
                    )
                    grid_counts.append(count)

            gc = np.array(grid_counts, dtype=np.float64)
            grid_std     = np.std(gc)
            grid_entropy = -np.sum(gc / (n_total + 1e-8) *
                                   np.log(gc / (n_total + 1e-8) + 1e-10))
            grid_max = gc.max() / (n_total + 1e-8)
            grid_min = gc.min() / (n_total + 1e-8)
        else:
            grid_std = grid_entropy = grid_max = grid_min = 0

        # === ZONE FEATURES — 4x4 grid using image-relative coords (80) ===
        # 16 zones × 5 stats: count_ratio, end_ratio, bif_ratio,
        #                       sin(mean_angle), cos(mean_angle)
        # Image-relative normalisation keeps zones spatially consistent across
        # impressions of the same finger (unlike bounding-box normalisation).
        if image_shape is not None and len(coords) > 0:
            img_h, img_w = float(image_shape[0]), float(image_shape[1])
            norm_x = coords[:, 0] / img_h   # row → [0, 1]
            norm_y = coords[:, 1] / img_w   # col → [0, 1]
        else:
            # Fallback: normalise within the minutiae bounding box
            norm_x = (coords[:, 0] - coords[:, 0].min()) / max(coords[:, 0].max() - coords[:, 0].min(), 1)
            norm_y = (coords[:, 1] - coords[:, 1].min()) / max(coords[:, 1].max() - coords[:, 1].min(), 1)

        n_zones = 4
        zone_feats = []
        angle_rad  = np.deg2rad(angles)
        sin_a      = np.sin(angle_rad)
        cos_a      = np.cos(angle_rad)

        for zi in range(n_zones):
            for zj in range(n_zones):
                x0, x1 = zi / n_zones, (zi + 1) / n_zones
                y0, y1 = zj / n_zones, (zj + 1) / n_zones
                mask = (norm_x >= x0) & (norm_x < x1) & (norm_y >= y0) & (norm_y < y1)
                zc = int(mask.sum())

                zone_feats.append(zc / (n_total + 1e-8))           # count ratio

                if zc > 0:
                    zt = types[mask]
                    zone_feats.append(np.sum(zt == "ending")       / (zc + 1e-8))
                    zone_feats.append(np.sum(zt == "bifurcation")  / (zc + 1e-8))
                    zone_feats.append(float(sin_a[mask].mean()))
                    zone_feats.append(float(cos_a[mask].mean()))
                else:
                    zone_feats.extend([0.0, 0.0, 0.0, 0.0])

        zone_array = np.array(zone_feats, dtype=np.float32)   # (80,)

        # Assemble feature vector — 128 dimensions total
        vector = np.hstack([
            # Counting (3) — density + fractions, resolution-independent
            count_density, end_frac, bif_frac,
            # Distance (8)
            dist_mean, dist_std, dist_min, dist_max, dist_median, dist_q25, dist_q75, dist_skew,
            # Angle (8)
            angle_mean, angle_std, angle_min, angle_max, angle_median, angle_q25, angle_q75, angle_range,
            # Nearest neighbor (9)
            nn_dist_mean, nn_dist_std, nn_dist_min, nn_dist_max, nn_dist_median, nn_dist_q25,
            nn_angle_mean, nn_angle_std, nn_angle_max,
            # Type-specific (8)
            end_dist_mean, end_angle_spread, bif_dist_mean, bif_angle_spread, ratio_end_bif,
            end_ratio, bif_ratio, inter_centroid_dist,
            # Spatial summary (4)
            grid_std, grid_entropy, grid_max, grid_min,
            # Orientation histogram (8)
            hist,
            # Zone features (80)
            zone_array,
        ])

        result = vector.astype(np.float32)
        if result.shape[0] != self.VECTOR_DIM:
            raise ValueError(
                f"fingerprint_to_vector produced {result.shape[0]} dimensions, "
                f"expected {self.VECTOR_DIM}. Check feature assembly."
            )
        return result

    def extract_minutiae_from_image(self, path):
        """Extract minutiae features from a single fingerprint image."""
        with self._cache_lock:
            if path in self.cache:
                return self.cache[path]

        img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
        if img is None:
            raise FileNotFoundError(f"Image not found: {path}")

        max_dim = 800
        if max(img.shape) > max_dim:
            scale = max_dim / max(img.shape)
            img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

        with Timer(f"Extract minutiae from {os.path.basename(path)}"):
            # Step 1: Preprocessing
            enhanced = self.enhance_contrast_clahe(img)

            # Step 2: Gabor filtering (uses pre-computed kernels)
            gabor_filtered = self.apply_gabor_filter(enhanced)

            # Step 3: Binarization
            binary = self.adaptive_binarize(gabor_filtered)

            # Step 4: Skeletonization
            skel = self.thin_image(binary)

            # Step 5: Extract raw minutiae
            raw = self.estimate_minutiae(skel)

            # Step 6: Filter spurious
            filtered = self.filter_spurious(raw, skel)

            # Step 7: Remove false minutiae
            cleaned = self.remove_false_minutiae(filtered, skel)

            # Step 8: Compute ridge angles from smooth orientation field
            orientation_field = self.compute_orientation_field(gabor_filtered)
            for m in cleaned:
                m["angle"] = float(orientation_field[m["x"], m["y"]])

        features = {
            "image": os.path.basename(path),
            "n_minutiae": len(cleaned),
            "minutiae": cleaned,
            "image_shape": img.shape[:2],   # (height, width) for zone normalisation
        }

        with self._cache_lock:
            if len(self.cache) >= self.cache_size:
                self.cache.pop(next(iter(self.cache)))
            self.cache[path] = (features, skel, img)

        return features, skel, img

    def clear_cache(self):
        """Clear the extraction cache."""
        with self._cache_lock:
            self.cache.clear()
        log.debug("Extraction cache cleared.")
