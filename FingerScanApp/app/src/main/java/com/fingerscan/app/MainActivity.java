package com.fingerscan.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.bumptech.glide.Glide;
import com.bumptech.glide.load.engine.DiskCacheStrategy;
import java.io.File;

public class MainActivity extends AppCompatActivity {

    private static final int CAMERA_PERMISSION_CODE = 100;

    // Finger order matches fingerViews[] index
    private static final String[] FINGERS = {"Thumb", "Index", "Middle", "Ring", "Pinky"};

    private static final int COLOR_DEFAULT  = Color.parseColor("#F5D0A9");
    private static final int COLOR_CAPTURED = Color.parseColor("#A5D6A7");
    private static final int COLOR_SELECTED = Color.parseColor("#4CAF50");
    private static final int COLOR_STROKE   = Color.parseColor("#C8A882");

    private String selectedHand   = "Left";
    private String selectedFinger = "Thumb";

    private View[]     fingerViews;
    private Button     btnLeft, btnRight;
    private TextView   tvReaderStatus, tvCapturedCount, tvHandLabel;
    private ImageView  ivFingerprintPreview;
    private FrameLayout handContainer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        btnLeft              = findViewById(R.id.btn_left_hand);
        btnRight             = findViewById(R.id.btn_right_hand);
        tvReaderStatus       = findViewById(R.id.tv_reader_status);
        tvCapturedCount      = findViewById(R.id.tv_captured_count);
        tvHandLabel          = findViewById(R.id.tv_hand_label);
        ivFingerprintPreview = findViewById(R.id.iv_fingerprint_preview);
        handContainer        = findViewById(R.id.hand_container);

        fingerViews = new View[]{
            findViewById(R.id.btn_thumb),
            findViewById(R.id.btn_index),
            findViewById(R.id.btn_middle),
            findViewById(R.id.btn_ring),
            findViewById(R.id.btn_pinky)
        };

        setupHandButtons();
        setupFingerViews();

        findViewById(R.id.btn_scan).setOnClickListener(v -> {
            if (checkCameraPermission()) openCapture();
            else requestCameraPermission();
        });

        findViewById(R.id.btn_gallery).setOnClickListener(v ->
                startActivity(new Intent(this, GalleryActivity.class)));
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateUI();
    }

    // ── Hand / finger setup ──────────────────────────────────────────────────

    private void setupHandButtons() {
        btnLeft.setOnClickListener(v -> { selectedHand = "Left";  applyHandToggle(); updateUI(); });
        btnRight.setOnClickListener(v -> { selectedHand = "Right"; applyHandToggle(); updateUI(); });
        applyHandToggle();
    }

    private void applyHandToggle() {
        boolean left = "Left".equals(selectedHand);

        int activeColor   = ContextCompat.getColor(this, R.color.primary);
        int inactiveColor = ContextCompat.getColor(this, R.color.surface_variant);
        int activeText    = Color.WHITE;
        int inactiveText  = ContextCompat.getColor(this, R.color.text_secondary);

        btnLeft.setBackgroundTintList(android.content.res.ColorStateList.valueOf(left  ? activeColor : inactiveColor));
        btnLeft.setTextColor(left  ? activeText : inactiveText);
        btnRight.setBackgroundTintList(android.content.res.ColorStateList.valueOf(!left ? activeColor : inactiveColor));
        btnRight.setTextColor(!left ? activeText : inactiveText);

        // Mirror the whole hand for right hand; counter-mirror the text label so it stays readable
        handContainer.setScaleX(left ? 1f : -1f);
        tvHandLabel.setScaleX(left ? 1f : -1f);
        tvHandLabel.setText(left ? "left" : "right");
    }

    private void setupFingerViews() {
        for (int i = 0; i < fingerViews.length; i++) {
            final String finger = FINGERS[i];
            fingerViews[i].setOnClickListener(v -> {
                selectedFinger = finger;
                updateUI();
            });
        }
    }

    // ── UI refresh ───────────────────────────────────────────────────────────

    private void updateUI() {
        updateFingerHighlights();
        updateCapturedCount();
        updateReaderStatus();
        updateFingerprintPreview();
    }

    private void updateFingerHighlights() {
        int radius = dp(12);
        int stroke = dp(1);
        for (int i = 0; i < fingerViews.length; i++) {
            boolean isSelected = FINGERS[i].equals(selectedFinger);
            boolean isCaptured = isCaptured(selectedHand, FINGERS[i]);
            int fill = isSelected ? COLOR_SELECTED : (isCaptured ? COLOR_CAPTURED : COLOR_DEFAULT);
            GradientDrawable bg = new GradientDrawable();
            bg.setCornerRadius(radius);
            bg.setColor(fill);
            bg.setStroke(stroke, COLOR_STROKE);
            fingerViews[i].setBackground(bg);
        }
    }

    private void updateReaderStatus() {
        boolean hasPerm = checkCameraPermission();
        tvReaderStatus.setText(hasPerm ? "Reader is on" : "Reader is off");
        tvReaderStatus.setTextColor(hasPerm ? Color.parseColor("#4CAF50") : Color.parseColor("#E53935"));
    }

    private void updateCapturedCount() {
        File dir = new File(getFilesDir(), "fingerprints");
        int count = 0;
        if (dir.exists() && dir.listFiles() != null) count = dir.listFiles().length;
        tvCapturedCount.setText("Captured: " + count + " / 10");
    }

    private void updateFingerprintPreview() {
        File dir  = new File(getFilesDir(), "fingerprints");
        File file = new File(dir, selectedHand + "_" + selectedFinger + ".jpg");
        if (file.exists()) {
            ivFingerprintPreview.clearColorFilter();
            Glide.with(this)
                    .load(file)
                    .skipMemoryCache(true)
                    .diskCacheStrategy(DiskCacheStrategy.NONE)
                    .into(ivFingerprintPreview);
        } else {
            ivFingerprintPreview.setImageResource(R.drawable.ic_fingerprint);
            ivFingerprintPreview.setColorFilter(Color.parseColor("#CCCCCC"));
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private boolean isCaptured(String hand, String finger) {
        return new File(new File(getFilesDir(), "fingerprints"), hand + "_" + finger + ".jpg").exists();
    }

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics());
    }

    private void openCapture() {
        Intent intent = new Intent(this, CaptureActivity.class);
        intent.putExtra("hand", selectedHand);
        intent.putExtra("finger", selectedFinger);
        startActivity(intent);
    }

    private boolean checkCameraPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void requestCameraPermission() {
        ActivityCompat.requestPermissions(this,
                new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_CODE);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == CAMERA_PERMISSION_CODE) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) openCapture();
            else Toast.makeText(this, "Camera permission required", Toast.LENGTH_LONG).show();
        }
    }
}