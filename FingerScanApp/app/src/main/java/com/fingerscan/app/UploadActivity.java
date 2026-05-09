package com.fingerscan.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import com.bumptech.glide.Glide;
import com.google.android.material.card.MaterialCardView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;

public class UploadActivity extends AppCompatActivity {

    public static final String EXTRA_FILE_PATH = "file_path";
    public static final String EXTRA_MODE      = "mode";

    public static final String MODE_ENROLL   = "enroll";
    public static final String MODE_IDENTIFY = "identify";

    private String mode;
    private File   imageFile;

    private ImageView      ivFingerprint;
    private TextView       tvFilename, tvMode, tvResult;
    private EditText       etServerUrl, etPersonId, etName;
    private LinearLayout   llEnrollFields;
    private Button         btnUpload;
    private ProgressBar    progressBar;
    private MaterialCardView cardResult;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_upload);

        if (getSupportActionBar() != null)
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);

        ivFingerprint  = findViewById(R.id.iv_fingerprint);
        tvFilename     = findViewById(R.id.tv_filename);
        tvMode         = findViewById(R.id.tv_mode);
        tvResult       = findViewById(R.id.tv_result);
        etServerUrl    = findViewById(R.id.et_server_url);
        etPersonId     = findViewById(R.id.et_person_id);
        etName         = findViewById(R.id.et_name);
        llEnrollFields = findViewById(R.id.ll_enroll_fields);
        btnUpload      = findViewById(R.id.btn_upload);
        progressBar    = findViewById(R.id.progress_bar);
        cardResult     = findViewById(R.id.card_result);

        mode = getIntent().getStringExtra(EXTRA_MODE);
        String filePath = getIntent().getStringExtra(EXTRA_FILE_PATH);

        if (filePath == null) { finish(); return; }
        imageFile = new File(filePath);
        if (!imageFile.exists()) { finish(); return; }

        Glide.with(this).load(imageFile).into(ivFingerprint);
        tvFilename.setText(imageFile.getName());

        if (MODE_ENROLL.equals(mode)) {
            tvMode.setText("Enroll");
            tvMode.setBackgroundColor(Color.parseColor("#1976D2"));
            llEnrollFields.setVisibility(View.VISIBLE);
            btnUpload.setText("Enroll Fingerprint");
            if (getSupportActionBar() != null) getSupportActionBar().setTitle("Enroll to Server");
        } else {
            tvMode.setText("Identify");
            tvMode.setBackgroundColor(Color.parseColor("#388E3C"));
            llEnrollFields.setVisibility(View.GONE);
            btnUpload.setText("Identify Fingerprint");
            if (getSupportActionBar() != null) getSupportActionBar().setTitle("Identify Fingerprint");
        }

        etServerUrl.setText(ApiClient.getSavedUrl(this));
        btnUpload.setOnClickListener(v -> startUpload());
    }

    // ── Upload ───────────────────────────────────────────────────────────────

    private void startUpload() {
        String url = etServerUrl.getText().toString().trim();
        if (url.isEmpty()) {
            Toast.makeText(this, "Enter the server URL", Toast.LENGTH_SHORT).show();
            return;
        }
        ApiClient.saveUrl(this, url);
        ApiClient client = new ApiClient(url);

        setLoading(true);

        if (MODE_ENROLL.equals(mode)) {
            String personId = etPersonId.getText().toString().trim();
            String name     = etName.getText().toString().trim();
            if (personId.isEmpty() || name.isEmpty()) {
                Toast.makeText(this, "Enter Patient ID and Name", Toast.LENGTH_SHORT).show();
                setLoading(false);
                return;
            }
            client.enroll(imageFile, personId, name, new ApiClient.ApiCallback() {
                @Override public void onSuccess(String json) { runOnUiThread(() -> handleEnrollResult(json)); }
                @Override public void onFailure(String err)  { runOnUiThread(() -> showError(err)); }
            });
        } else {
            client.identify(imageFile, new ApiClient.ApiCallback() {
                @Override public void onSuccess(String json) { runOnUiThread(() -> handleIdentifyResult(json)); }
                @Override public void onFailure(String err)  { runOnUiThread(() -> showError(err)); }
            });
        }
    }

    // ── Result handlers ───────────────────────────────────────────────────────

    private void handleEnrollResult(String json) {
        setLoading(false);
        try {
            JSONObject obj       = new JSONObject(json);
            String     personId  = obj.optString("person_id", "?");
            int        templates = obj.optInt("total_templates", 0);

            showResult(
                "Enrolled successfully\n\n"
                + "Patient ID : " + personId + "\n"
                + "Templates  : " + templates,
                true
            );
        } catch (Exception e) {
            showResult(json, true);
        }
    }

    private void handleIdentifyResult(String json) {
        setLoading(false);
        try {
            JSONObject    resp    = new JSONObject(json);
            JSONObject    top     = resp.optJSONObject("top_match");
            JSONArray     enrolled= resp.optJSONArray("enrolled_matches");

            StringBuilder sb = new StringBuilder();

            if (top != null) {
                String subject    = top.optString("name", top.optString("subject_id", "Unknown"));
                double confidence = top.optDouble("confidence", 0);
                sb.append("Best match : ").append(subject).append("\n");
                sb.append("Confidence : ").append(String.format("%.1f", confidence)).append("%\n");
            } else {
                sb.append("No match found above threshold\n");
            }

            if (enrolled != null && enrolled.length() > 0) {
                sb.append("\nEnrolled matches:\n");
                for (int i = 0; i < Math.min(enrolled.length(), 3); i++) {
                    JSONObject m    = enrolled.getJSONObject(i);
                    String     name = m.optString("name", m.optString("person_id", "?"));
                    double     conf = m.optDouble("confidence", 0);
                    sb.append("  ").append(i + 1).append(". ")
                      .append(name).append("  (").append(String.format("%.1f", conf)).append("%)\n");
                }
            }

            showResult(sb.toString().trim(), top != null);
        } catch (Exception e) {
            showResult(json, true);
        }
    }

    // ── UI helpers ─────────────────────────────────────────────────────────────

    private void setLoading(boolean loading) {
        progressBar.setVisibility(loading ? View.VISIBLE : View.GONE);
        btnUpload.setEnabled(!loading);
        cardResult.setVisibility(View.GONE);
    }

    private void showResult(String text, boolean success) {
        tvResult.setText(text);
        tvResult.setTextColor(success ? Color.parseColor("#1B5E20") : Color.parseColor("#B71C1C"));
        cardResult.setVisibility(View.VISIBLE);
    }

    private void showError(String error) {
        setLoading(false);
        showResult(error, false);
    }

    @Override
    public boolean onSupportNavigateUp() {
        onBackPressed();
        return true;
    }
}
