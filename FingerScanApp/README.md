# FingerScanApp — Android Fingerprint Capture & Upload

A native Android app (Java + CameraX) that captures contactless fingerprint photos and uploads them directly to the BioHealth Flask server for enrollment and identification.

---

## Features

| Feature | Description |
|---|---|
| Hand & finger selection | Left / Right hand · Thumb, Index, Middle, Ring, Pinky |
| Live camera capture | CameraX with scan-line overlay and quality indicator |
| Local gallery | View, share, or delete all captured fingerprints |
| **Enroll to server** | POST a captured fingerprint to `/api/enroll` with patient ID + name |
| **Identify** | POST a fingerprint to `/api/identify` and see the top match + confidence |
| Persistent server URL | Server address is saved in SharedPreferences — enter once |

---

## Java source files

| File | Purpose |
|---|---|
| `MainActivity.java` | Hand + finger selection home screen |
| `CaptureActivity.java` | CameraX live capture |
| `GalleryActivity.java` | Grid of saved fingerprints (tap → options) |
| `UploadActivity.java` | Enroll / Identify screen with result display |
| `ApiClient.java` | OkHttp client — POST multipart to Flask |
| `FingerprintProcessor.java` | Image processing before save |

---

## How to Build the APK

### Requirements

- **Android Studio** — [developer.android.com/studio](https://developer.android.com/studio)
- **Java JDK 8+**
- Android phone with USB cable (for direct install)

### Steps

1. Open Android Studio → **Open** → select the `FingerScanApp` folder
2. Wait for Gradle sync to finish (2–5 min on first run — downloads all dependencies)
3. **Build → Build Bundle(s) / APK(s) → Build APK(s)**
4. Click **locate** in the success popup to find the APK

APK output path:
```
FingerScanApp/app/build/outputs/apk/debug/app-debug.apk
```

To install directly on a connected phone:
- Enable **Developer Options → USB Debugging** on the phone
- Click the green ▶ Run button in Android Studio

---

## Connecting to the Flask Server

1. Start the Flask server on your PC:
   ```bash
   python scripts/server.py        # default port 5000
   ```
2. Find your PC's local IP address (e.g. `192.168.1.50`)
3. In the app: Gallery → tap any fingerprint → **Enroll to Server** or **Identify**
4. Enter the server URL: `http://192.168.1.50:5000`
   - The URL is saved automatically — only needs to be entered once
5. For **Enroll**: fill in Patient ID and Full Name, tap **Enroll Fingerprint**
6. For **Identify**: tap **Identify Fingerprint** — the top match and confidence display immediately

> The phone and PC must be on the **same Wi-Fi network**.

---

## Enrollment Steps

1. Capture a finger in the app
2. Open Gallery and tap the fingerprint
3. Select **Enroll to Server**
4. Enter the server URL, Patient ID, and Full Name
5. Tap **Enroll Fingerprint**
6. The server responds with the assigned Patient ID and total template count

## Identification Steps

1. Capture a finger in the app
2. Open Gallery and tap the fingerprint
3. Select **Identify**
4. Enter the server URL
5. Tap **Identify Fingerprint**
6. The top match name and confidence percentage are displayed

---

## Permissions

| Permission | Reason |
|---|---|
| `CAMERA` | Capture fingerprint photos |
| `INTERNET` | Upload fingerprints to Flask server |
| `WRITE_EXTERNAL_STORAGE` | Save to gallery (Android ≤ 9) |
| `READ_EXTERNAL_STORAGE` | Read saved images (Android ≤ 12) |

---

## Project layout

| Path | Description |
|---|---|
| `app/build.gradle` | OkHttp + CameraX + Glide dependencies |
| `app/src/main/AndroidManifest.xml` | Permissions + activity declarations |
| `java/…/MainActivity.java` | Home screen |
| `java/…/CaptureActivity.java` | Camera capture |
| `java/…/GalleryActivity.java` | Image gallery |
| `java/…/UploadActivity.java` | Server upload screen (new) |
| `java/…/ApiClient.java` | HTTP client (new) |
| `res/layout/activity_upload.xml` | Upload screen layout (new) |
| `res/values/colors.xml` | App colour palette |
| `res/xml/file_paths.xml` | FileProvider paths |
