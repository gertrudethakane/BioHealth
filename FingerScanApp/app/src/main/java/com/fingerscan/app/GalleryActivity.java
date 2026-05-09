package com.fingerscan.app;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.EditText;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.recyclerview.widget.GridLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.bumptech.glide.Glide;
import com.bumptech.glide.load.engine.DiskCacheStrategy;
import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class GalleryActivity extends AppCompatActivity {

    private RecyclerView recyclerView;
    private TextView tvEmpty, tvCount;
    private List<File> imageFiles = new ArrayList<>();
    private FingerprintAdapter adapter;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_gallery);

        if (getSupportActionBar() != null) {
            getSupportActionBar().setTitle("Fingerprint Gallery");
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
        }

        recyclerView = findViewById(R.id.recycler_view);
        tvEmpty = findViewById(R.id.tv_empty);
        tvCount = findViewById(R.id.tv_count);

        recyclerView.setLayoutManager(new GridLayoutManager(this, 3));
        adapter = new FingerprintAdapter(imageFiles);
        recyclerView.setAdapter(adapter);

        loadImages();

        findViewById(R.id.btn_clear_all).setOnClickListener(v -> confirmClearAll());
    }

    private void loadImages() {
        imageFiles.clear();
        File dir = new File(getFilesDir(), "fingerprints");
        if (dir.exists() && dir.listFiles() != null) {
            File[] files = dir.listFiles();
            if (files != null) {
                Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
                imageFiles.addAll(Arrays.asList(files));
            }
        }

        adapter.notifyDataSetChanged();
        tvEmpty.setVisibility(imageFiles.isEmpty() ? View.VISIBLE : View.GONE);
        recyclerView.setVisibility(imageFiles.isEmpty() ? View.GONE : View.VISIBLE);
        tvCount.setText(imageFiles.size() + " fingerprint" + (imageFiles.size() != 1 ? "s" : "") + " saved");
    }

    private void confirmClearAll() {
        if (imageFiles.isEmpty()) {
            Toast.makeText(this, "No fingerprints to delete", Toast.LENGTH_SHORT).show();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Clear All")
                .setMessage("Delete all " + imageFiles.size() + " fingerprints? This cannot be undone.")
                .setPositiveButton("Delete All", (d, w) -> clearAll())
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void clearAll() {
        File dir = new File(getFilesDir(), "fingerprints");
        if (dir.exists() && dir.listFiles() != null) {
            for (File f : dir.listFiles()) f.delete();
        }
        loadImages();
        Toast.makeText(this, "All fingerprints deleted", Toast.LENGTH_SHORT).show();
    }

    @Override
    public boolean onSupportNavigateUp() {
        onBackPressed();
        return true;
    }

    // ---- Adapter ----
    class FingerprintAdapter extends RecyclerView.Adapter<FingerprintAdapter.ViewHolder> {
        private List<File> files;

        FingerprintAdapter(List<File> files) { this.files = files; }

        @Override
        public ViewHolder onCreateViewHolder(ViewGroup parent, int viewType) {
            View v = LayoutInflater.from(parent.getContext())
                    .inflate(R.layout.item_fingerprint, parent, false);
            return new ViewHolder(v);
        }

        @Override
        public void onBindViewHolder(ViewHolder holder, int position) {
            File file = files.get(position);
            String name = file.getName().replace(".jpg", "").replace("_", " ");
            holder.tvLabel.setText(name);

            Glide.with(GalleryActivity.this)
                    .load(file)
                    .skipMemoryCache(true)
                    .diskCacheStrategy(DiskCacheStrategy.NONE)
                    .centerCrop()
                    .into(holder.ivThumb);

            holder.itemView.setOnClickListener(v -> showOptions(file, position));
        }

        @Override
        public int getItemCount() { return files.size(); }

        class ViewHolder extends RecyclerView.ViewHolder {
            ImageView ivThumb;
            TextView tvLabel;
            ViewHolder(View v) {
                super(v);
                ivThumb = v.findViewById(R.id.iv_thumb);
                tvLabel = v.findViewById(R.id.tv_label);
            }
        }
    }

    private void showOptions(File file, int position) {
        String name = file.getName().replace(".jpg", "").replace("_", " ");
        new AlertDialog.Builder(this)
                .setTitle(name)
                .setItems(new String[]{"Enroll to Server", "Identify", "Share", "Delete"}, (d, which) -> {
                    if      (which == 0) openUpload(file, UploadActivity.MODE_ENROLL);
                    else if (which == 1) openUpload(file, UploadActivity.MODE_IDENTIFY);
                    else if (which == 2) shareFile(file);
                    else                deleteFile(file, position);
                })
                .show();
    }

    private void openUpload(File file, String mode) {
        Intent intent = new Intent(this, UploadActivity.class);
        intent.putExtra(UploadActivity.EXTRA_FILE_PATH, file.getAbsolutePath());
        intent.putExtra(UploadActivity.EXTRA_MODE, mode);
        startActivity(intent);
    }

    private void shareFile(File file) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".file_provider", file);
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("image/jpeg");
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(intent, "Share Fingerprint"));
        } catch (Exception e) {
            Toast.makeText(this, "Cannot share file", Toast.LENGTH_SHORT).show();
        }
    }

    private void deleteFile(File file, int position) {
        new AlertDialog.Builder(this)
                .setTitle("Delete")
                .setMessage("Delete this fingerprint?")
                .setPositiveButton("Delete", (d, w) -> {
                    file.delete();
                    loadImages();
                    Toast.makeText(this, "Deleted", Toast.LENGTH_SHORT).show();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }
}
