package com.fingerscan.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;
import java.io.IOException;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.MultipartBody;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class ApiClient {

    private static final String PREFS_NAME  = "fingerscan_prefs";
    private static final String KEY_URL     = "server_url";
    public  static final String DEFAULT_URL = "http://192.168.1.100:5000";

    private static final MediaType JPEG = MediaType.parse("image/jpeg");

    private final OkHttpClient http;
    private final String       baseUrl;

    public ApiClient(String baseUrl) {
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.http    = new OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .build();
    }

    // ── Persist / restore server URL ────────────────────────────────────────

    public static String getSavedUrl(Context ctx) {
        return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                  .getString(KEY_URL, DEFAULT_URL);
    }

    public static void saveUrl(Context ctx, String url) {
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
           .edit().putString(KEY_URL, url).apply();
    }

    // ── Public API calls ─────────────────────────────────────────────────────

    public interface ApiCallback {
        void onSuccess(String json);
        void onFailure(String error);
    }

    /** POST /api/enroll — multipart: image, person_id, name */
    public void enroll(File image, String personId, String name, ApiCallback cb) {
        RequestBody body = new MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("image",     image.getName(),
                                 RequestBody.create(image, JPEG))
                .addFormDataPart("person_id", personId)
                .addFormDataPart("name",      name)
                .build();
        post(baseUrl + "/api/enroll", body, cb);
    }

    /** POST /api/identify — multipart: image */
    public void identify(File image, ApiCallback cb) {
        RequestBody body = new MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("image", image.getName(),
                                 RequestBody.create(image, JPEG))
                .build();
        post(baseUrl + "/api/identify", body, cb);
    }

    // ── Internal ─────────────────────────────────────────────────────────────

    private void post(String url, RequestBody body, ApiCallback cb) {
        Request request = new Request.Builder().url(url).post(body).build();
        http.newCall(request).enqueue(new Callback() {
            @Override
            public void onResponse(Call call, Response response) throws IOException {
                String json = response.body() != null ? response.body().string() : "";
                if (response.isSuccessful()) cb.onSuccess(json);
                else cb.onFailure("HTTP " + response.code() + ": " + json);
            }

            @Override
            public void onFailure(Call call, IOException e) {
                cb.onFailure("Network error: " + e.getMessage());
            }
        });
    }
}
