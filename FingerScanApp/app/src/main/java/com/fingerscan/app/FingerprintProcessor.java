package com.fingerscan.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;

import java.util.Arrays;

public class FingerprintProcessor {

    public static Bitmap process(Bitmap input) {
        if (input == null) return null;

        int w = input.getWidth();
        int h = input.getHeight();

        int[] pixels = new int[w * h];
        input.getPixels(pixels, 0, w, 0, 0, w, h);

        // 1. Convert to grayscale
        int[] gray = toGray(pixels);

        // 2. Improve contrast
        int[] enhanced = contrastStretch(gray, w, h);

        // 3. Light blur only
        enhanced = gaussianBlurSigma(enhanced, w, h, 1.0f);

        // 4. Extract ridge texture using gradients
        boolean[][] ridges = extractRidges(enhanced, w, h);

        // 5. Remove tiny isolated noise
        ridges = removeSmallNoise(ridges, w, h);

        // 6. Thin ridges last
        boolean[][] skeleton = zhangSuenThin(ridges, w, h);

        // 7. Render final fingerprint
        return render(skeleton, w, h);
    }

    private static int[] toGray(int[] pixels) {
        int[] gray = new int[pixels.length];

        for (int i = 0; i < pixels.length; i++) {
            int p = pixels[i];

            int r = (p >> 16) & 0xff;
            int g = (p >> 8) & 0xff;
            int b = p & 0xff;

            gray[i] = (int) (0.299f * r + 0.587f * g + 0.114f * b);
        }

        return gray;
    }

    private static int[] contrastStretch(int[] gray, int w, int h) {
        int min = 255;
        int max = 0;

        for (int v : gray) {
            if (v < min) min = v;
            if (v > max) max = v;
        }

        int range = Math.max(1, max - min);
        int[] out = new int[w * h];

        for (int i = 0; i < gray.length; i++) {
            out[i] = clamp((gray[i] - min) * 255 / range);
        }

        return out;
    }

    private static boolean[][] extractRidges(int[] gray, int w, int h) {
        boolean[][] out = new boolean[h][w];

        // Lower value = more ridges, more noise
        // Higher value = fewer ridges, cleaner output
        int threshold = 35;

        for (int y = 1; y < h - 1; y++) {
            for (int x = 1; x < w - 1; x++) {

                int gx =
                        -gray[(y - 1) * w + (x - 1)] + gray[(y - 1) * w + (x + 1)] +
                        -2 * gray[y * w + (x - 1)] + 2 * gray[y * w + (x + 1)] +
                        -gray[(y + 1) * w + (x - 1)] + gray[(y + 1) * w + (x + 1)];

                int gy =
                        -gray[(y - 1) * w + (x - 1)] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + (x + 1)] +
                         gray[(y + 1) * w + (x - 1)] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + (x + 1)];

                int mag = Math.abs(gx) + Math.abs(gy);

                out[y][x] = mag > threshold;
            }
        }

        return out;
    }

    private static boolean[][] removeSmallNoise(boolean[][] img, int w, int h) {
        boolean[][] out = new boolean[h][w];

        for (int y = 1; y < h - 1; y++) {
            for (int x = 1; x < w - 1; x++) {
                if (!img[y][x]) continue;

                int neighbors = 0;

                for (int dy = -1; dy <= 1; dy++) {
                    for (int dx = -1; dx <= 1; dx++) {
                        if (dx == 0 && dy == 0) continue;
                        if (img[y + dy][x + dx]) neighbors++;
                    }
                }

                // Keep pixels that are part of a ridge, remove isolated dots
                if (neighbors >= 1) {
                    out[y][x] = true;
                }
            }
        }

        return out;
    }

    private static int[] gaussianBlurSigma(int[] gray, int w, int h, float sigma) {
        int r = (int) Math.ceil(3 * sigma);

        float[] k = new float[2 * r + 1];
        float sum = 0;

        for (int i = -r; i <= r; i++) {
            k[i + r] = (float) Math.exp(-0.5f * i * i / (sigma * sigma));
            sum += k[i + r];
        }

        for (int i = 0; i < k.length; i++) {
            k[i] /= sum;
        }

        int[] tmp = new int[w * h];
        int[] out = new int[w * h];

        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                float s = 0;

                for (int d = -r; d <= r; d++) {
                    int nx = Math.max(0, Math.min(w - 1, x + d));
                    s += gray[y * w + nx] * k[d + r];
                }

                tmp[y * w + x] = (int) s;
            }
        }

        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                float s = 0;

                for (int d = -r; d <= r; d++) {
                    int ny = Math.max(0, Math.min(h - 1, y + d));
                    s += tmp[ny * w + x] * k[d + r];
                }

                out[y * w + x] = (int) s;
            }
        }

        return out;
    }

    private static boolean[][] zhangSuenThin(boolean[][] img, int w, int h) {
        boolean[][] cur = new boolean[h][w];

        for (int y = 0; y < h; y++) {
            cur[y] = img[y].clone();
        }

        boolean[] del = new boolean[w * h];
        boolean changed;

        do {
            changed = false;

            for (int pass = 0; pass < 2; pass++) {
                Arrays.fill(del, false);

                for (int y = 1; y < h - 1; y++) {
                    for (int x = 1; x < w - 1; x++) {
                        if (!cur[y][x]) continue;

                        int p2 = b(cur, x, y - 1);
                        int p3 = b(cur, x + 1, y - 1);
                        int p4 = b(cur, x + 1, y);
                        int p5 = b(cur, x + 1, y + 1);
                        int p6 = b(cur, x, y + 1);
                        int p7 = b(cur, x - 1, y + 1);
                        int p8 = b(cur, x - 1, y);
                        int p9 = b(cur, x - 1, y - 1);

                        int B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;

                        int A = 0;
                        int[] s = {p2, p3, p4, p5, p6, p7, p8, p9, p2};

                        for (int i = 0; i < 8; i++) {
                            if (s[i] == 0 && s[i + 1] == 1) {
                                A++;
                            }
                        }

                        boolean ok = B >= 2 && B <= 6 && A == 1;

                        if (pass == 0) {
                            ok = ok && (p2 * p4 * p6 == 0) && (p4 * p6 * p8 == 0);
                        } else {
                            ok = ok && (p2 * p4 * p8 == 0) && (p2 * p6 * p8 == 0);
                        }

                        if (ok) {
                            del[y * w + x] = true;
                            changed = true;
                        }
                    }
                }

                for (int i = 0; i < w * h; i++) {
                    if (del[i]) {
                        cur[i / w][i % w] = false;
                    }
                }
            }

        } while (changed);

        return cur;
    }

    private static int b(boolean[][] m, int x, int y) {
        return m[y][x] ? 1 : 0;
    }

    private static Bitmap render(boolean[][] skeleton, int w, int h) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        bmp.eraseColor(Color.WHITE);

        Canvas canvas = new Canvas(bmp);
        Paint p = new Paint();
        p.setColor(Color.BLACK);
        p.setStrokeWidth(1.6f);

        for (int y = 0; y < h; y++) {
            
            for (int x = 0; x < w; x++) {
                if (skeleton[y][x]) {
                    canvas.drawPoint(x, y, p);
                }
            }
        }

        return bmp;
    }

    private static int clamp(int v) {
        return Math.max(0, Math.min(255, v));
    }
}