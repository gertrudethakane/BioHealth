package com.fingerscan.app;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.graphics.*;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Display;
import android.view.View;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.*;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

public class CaptureActivity extends AppCompatActivity {

    private PreviewView  previewView;
    private ImageView    ivCaptured;
    private TextView     tvFingerLabel, tvInstruction, tvProgress, tvQuality, tvCheckmark;
    private View         scanLine;
    private ImageCapture imageCapture;

    private final Executor   bgExecutor  = Executors.newSingleThreadExecutor();
    private final Handler    mainHandler = new Handler(Looper.getMainLooper());

    private int    fingerStep = 0;
    private String handName   = "Left";

    // Must match MainActivity.FINGERS exactly — used as part of the saved filename
    private static final String[] FINGER_NAMES = {
        "Thumb", "Index", "Middle", "Ring", "Pinky"
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_capture);

        previewView   = findViewById(R.id.preview_view);
        ivCaptured    = findViewById(R.id.iv_captured);
        tvFingerLabel = findViewById(R.id.tv_finger_label);
        tvInstruction = findViewById(R.id.tv_instruction);
        tvProgress    = findViewById(R.id.tv_progress);
        tvQuality     = findViewById(R.id.tv_quality);
        tvCheckmark   = findViewById(R.id.tv_checkmark);
        scanLine      = findViewById(R.id.scan_line);

        if (getIntent().hasExtra("hand"))
            handName = getIntent().getStringExtra("hand");

        // Start from the finger the user tapped on the home screen
        String startFinger = getIntent().getStringExtra("finger");
        if (startFinger != null) {
            for (int i = 0; i < FINGER_NAMES.length; i++) {
                if (FINGER_NAMES[i].equals(startFinger)) { fingerStep = i; break; }
            }
        }

        updateLabels();
        startCamera();
        startScanLineAnimation();

        findViewById(R.id.btn_capture_now).setOnClickListener(v -> captureFrame());

        // Hide optional buttons that are handled elsewhere
        View u = findViewById(R.id.btn_unstable);    if (u != null) u.setVisibility(View.GONE);
        View s = findViewById(R.id.btn_save_anyway); if (s != null) s.setVisibility(View.GONE);
    }

    // ─── Camera setup ─────────────────────────────────────────────────────────

    private void startCamera() {
        ListenableFuture<ProcessCameraProvider> future =
                ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                ProcessCameraProvider cp = future.get();

                Preview preview = new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());

                int rotation;
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                    Display d = getDisplay();
                    rotation = d != null ? d.getRotation() : 0;
                } else {
                    rotation = getWindowManager().getDefaultDisplay().getRotation();
                }

                imageCapture = new ImageCapture.Builder()
                        .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                        .setTargetRotation(rotation)
                        .build();

                cp.unbindAll();
                androidx.camera.core.Camera cam = cp.bindToLifecycle(
                        this, CameraSelector.DEFAULT_BACK_CAMERA, preview, imageCapture);
                cam.getCameraControl().enableTorch(true);

            } catch (ExecutionException | InterruptedException e) {
                Log.e("CameraX", "Bind failed", e);
            }
        }, ContextCompat.getMainExecutor(this));
    }

    // ─── Capture + process ───────────────────────────────────────────────────

    private void captureFrame() {
        if (imageCapture == null) return;

        View btn = findViewById(R.id.btn_capture_now);
        btn.setEnabled(false);
        setQuality("● PROCESSING…", 0xFF0099CC);

        imageCapture.takePicture(ContextCompat.getMainExecutor(this),
            new ImageCapture.OnImageCapturedCallback() {
                @Override
                public void onCaptureSuccess(@NonNull ImageProxy image) {
                    Bitmap raw     = imageProxyToBitmap(image);
                    Bitmap rotated = rotateBitmap(raw, image.getImageInfo().getRotationDegrees());
                    image.close();

                    bgExecutor.execute(() -> {
                        Bitmap cropped   = centerCrop(rotated, 0.45f);
                        Bitmap processed = FingerprintProcessor.process(cropped);
                        saveAnnotated(processed,
                                handName + "_" + FINGER_NAMES[fingerStep]);
                        mainHandler.post(() -> {
                            showResult(processed);
                            btn.setEnabled(true);
                        });
                    });
                }

                @Override
                public void onError(@NonNull ImageCaptureException e) {
                    Toast.makeText(CaptureActivity.this,
                            "Capture failed", Toast.LENGTH_SHORT).show();
                    btn.setEnabled(true);
                    setQuality("● WAITING", 0xFF888888);
                }
            });
    }

    /**
     * Crops the orientation-corrected camera bitmap to the on-screen guide box.
     *
     * PreviewView uses FILL_CENTER: the camera image is scaled so that it completely
     * fills the preview, centered, with edges cropped.  We invert that transform to
     * map guide-box screen coordinates back to camera-image coordinates.
     *
     * @param bm  Rotation-corrected camera bitmap (portrait orientation)
     * @param gL/gT/gR/gB  Guide-box bounds in PreviewView-local pixels (read on UI thread)
     * @param pw/ph  PreviewView width/height in pixels (read on UI thread)
     */
    private static Bitmap cropToGuide(Bitmap bm,
                                       float gL, float gT, float gR, float gB,
                                       float pw, float ph) {
        if (pw <= 0 || ph <= 0 || gR <= gL || gB <= gT) return bm;

        float bw = bm.getWidth();
        float bh = bm.getHeight();

        // FILL_CENTER scale: largest scale that makes the image fill the preview entirely
        float scale   = Math.max(pw / bw, ph / bh);
        float offsetX = (pw - bw * scale) / 2f;   // negative if image wider than preview
        float offsetY = (ph - bh * scale) / 2f;   // negative if image taller than preview

        // Map guide corners from preview pixels → camera image pixels
        int x1 = Math.max(0,       (int)((gL - offsetX) / scale));
        int y1 = Math.max(0,       (int)((gT - offsetY) / scale));
        int x2 = Math.min((int)bw, (int) Math.ceil((gR - offsetX) / scale));
        int y2 = Math.min((int)bh, (int) Math.ceil((gB - offsetY) / scale));

        if (x2 <= x1 || y2 <= y1) return bm;
        return Bitmap.createBitmap(bm, x1, y1, x2 - x1, y2 - y1);
    }

    private void showResult(Bitmap processed) {
        ivCaptured.setImageBitmap(processed);
        ivCaptured.setVisibility(View.VISIBLE);
        tvCheckmark.setVisibility(View.VISIBLE);

        setQuality("● DONE", 0xFF007700);

        mainHandler.postDelayed(() -> {
            tvCheckmark.setVisibility(View.GONE);
            ivCaptured.setVisibility(View.GONE);
            setQuality("● WAITING", 0xFF888888);
            advance();
        }, 2200);
    }

    private void advance() {
        fingerStep++;
        if (fingerStep < FINGER_NAMES.length) {
            updateLabels();
        } else {
            tvFingerLabel.setText("ALL CAPTURED");
            tvInstruction.setText("All " + handName + " fingers scanned");
            mainHandler.postDelayed(this::finish, 1500);
        }
    }

    // ─── UI helpers ──────────────────────────────────────────────────────────

    private void updateLabels() {
        tvFingerLabel.setText((handName + " " + FINGER_NAMES[fingerStep]).toUpperCase());
        tvInstruction.setText("Hold finger 3–5 cm above camera · contactless");
        tvProgress.setText((fingerStep + 1) + " / " + FINGER_NAMES.length);
    }

    private void setQuality(String text, int color) {
        tvQuality.setText(text);
        tvQuality.setTextColor(color);
    }

    private void startScanLineAnimation() {
        ObjectAnimator anim = ObjectAnimator.ofFloat(scanLine, "translationY", -150f, 150f);
        anim.setDuration(1500);
        anim.setRepeatMode(ValueAnimator.REVERSE);
        anim.setRepeatCount(ValueAnimator.INFINITE);
        anim.start();
    }

    // ─── Save ────────────────────────────────────────────────────────────────

    private void saveAnnotated(Bitmap bmp, String name) {
        // Internal storage (MainActivity reads from here)
        File dir = new File(getFilesDir(), "fingerprints");
        if (!dir.exists()) dir.mkdirs();
        writeBitmap(bmp, new File(dir, name + ".jpg"));

        // External storage (GalleryActivity reads from here)
        writeBitmap(bmp, new File(getExternalFilesDir(null), name + ".jpg"));
    }

    private void writeBitmap(Bitmap bmp, File f) {
        try (FileOutputStream out = new FileOutputStream(f)) {
            bmp.compress(Bitmap.CompressFormat.JPEG, 95, out);
        } catch (Exception e) {
            Log.e("Save", "Failed: " + f.getPath(), e);
        }
    }

    private Bitmap centerCrop(Bitmap bitmap, float scale) {
        int w = bitmap.getWidth();
        int h = bitmap.getHeight();

        int size = (int) (Math.min(w, h) * scale);
        int x = (w - size) / 2;
        int y = (h - size) / 2;

        return Bitmap.createBitmap(bitmap, x, y, size, size);
    }

    // ─── Bitmap helpers ───────────────────────────────────────────────────────

    private Bitmap imageProxyToBitmap(ImageProxy image) {
        ByteBuffer buf = image.getPlanes()[0].getBuffer();
        byte[] bytes = new byte[buf.remaining()];
        buf.get(bytes);
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
    }

    private Bitmap rotateBitmap(Bitmap bmp, int degrees) {
        if (degrees == 0) return bmp;
        Matrix m = new Matrix();
        m.postRotate(degrees);
        return Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
    }
}