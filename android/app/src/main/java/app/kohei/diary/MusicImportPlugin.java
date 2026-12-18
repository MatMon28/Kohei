package app.kohei.diary;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "KoheiMusicImport")
public class MusicImportPlugin extends Plugin {
    private static final String TAG = "KoheiMusicImport";
    private static final String PREFS = "kohei_music_import";
    private static final String KEY_PENDING = "pending_items";
    private static final int MAX_ZIP_ENTRIES = 256;
    private static final int MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
    private static final long MAX_AUDIO_ENTRY_BYTES = 64L * 1024 * 1024;
    private static final long MAX_TOTAL_EXTRACTED_BYTES = 256L * 1024 * 1024;
    private static MusicImportPlugin activeInstance;

    private static boolean isInsideDir(File baseDir, File target) throws IOException {
        String baseCanonical = baseDir.getCanonicalPath();
        String targetCanonical = target.getCanonicalPath();
        return targetCanonical.startsWith(baseCanonical + File.separator);
    }

    private static String safeFilename(String requested, String fallback) {
        if (requested == null || requested.trim().isEmpty()) return fallback;
        String clean = requested.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (clean.isEmpty() || clean.equals(".") || clean.equals("..") || clean.contains("..") || clean.length() > 120) {
            return fallback;
        }
        return clean;
    }

    private static boolean isSafeZipEntryName(String name) {
        if (name == null || name.isEmpty() || name.startsWith("/") || name.contains("\\") || name.indexOf('\0') >= 0) {
            return false;
        }
        String[] parts = name.split("/", -1);
        for (String part : parts) {
            if (part.isEmpty() || ".".equals(part) || "..".equals(part)) {
                return false;
            }
        }
        return true;
    }

    @Override
    public void load() {
        activeInstance = this;
    }

    public static void stageIncomingIntent(Context context, Intent intent, Bridge bridge) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;

        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri single = getParcelableUri(intent, Intent.EXTRA_STREAM);
            if (single != null) uris.add(single);
        } else {
            List<Uri> multi = getParcelableUriList(intent, Intent.EXTRA_STREAM);
            if (multi != null) uris.addAll(multi);
        }
        if (uris.isEmpty()) return;
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);

        final Context appCtx = context.getApplicationContext();
        ExportStore.IO.execute(() -> {
            List<JSONObject> staged = new ArrayList<>();
            for (Uri uri : uris) {
                try {
                    JSONObject item = copyUriToAudioDir(appCtx, uri);
                    if (item != null) staged.add(item);
                } catch (Exception e) {
                    Log.w(TAG, "Failed staging audio URI: " + uri, e);
                }
            }
            if (staged.isEmpty()) return;

            synchronized (MusicImportPlugin.class) {
                SharedPreferences prefs = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
                JSONArray existing;
                try {
                    existing = new JSONArray(prefs.getString(KEY_PENDING, "[]"));
                } catch (Exception e) {
                    existing = new JSONArray();
                }
                for (JSONObject obj : staged) existing.put(obj);
                prefs.edit().putString(KEY_PENDING, existing.toString()).apply();
            }

            if (activeInstance != null) {
                activeInstance.notifyListeners("musicImportPending", new JSObject());
            } else if (bridge != null) {
                bridge.triggerWindowJSEvent("koheiMusicImportPending");
            }
        });
    }

    @SuppressWarnings("deprecation")
    private static Uri getParcelableUri(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(key, Uri.class);
        }
        return intent.getParcelableExtra(key);
    }

    @SuppressWarnings("deprecation")
    private static List<Uri> getParcelableUriList(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(key, Uri.class);
        }
        return intent.getParcelableArrayListExtra(key);
    }

    private static JSONObject copyUriToAudioDir(Context ctx, Uri uri) throws IOException {
        ContentResolver resolver = ctx.getContentResolver();
        String mimeType = resolver.getType(uri);
        if (mimeType == null || mimeType.isEmpty()) mimeType = "audio/mpeg";
        String filename = queryDisplayName(resolver, uri);
        if (filename == null || filename.isEmpty()) filename = "shared-audio.mp3";

        String ext = extensionFrom(mimeType, filename);
        String id = UUID.randomUUID().toString();
        File audioDir = new File(ctx.getFilesDir(), "audio");
        if (!audioDir.exists() && !audioDir.mkdirs()) {
            throw new IOException("Cannot create audio directory");
        }
        String relPath = "audio/" + id + "." + ext;
        File outFile = new File(ctx.getFilesDir(), relPath);
        if (!isInsideDir(audioDir, outFile)) {
            throw new IOException("Invalid audio output path");
        }

        long sizeBytes = 0;
        try (InputStream in = resolver.openInputStream(uri);
             FileOutputStream out = new FileOutputStream(outFile)) {
            if (in == null) {
                outFile.delete();
                return null;
            }
            byte[] buf = new byte[16384];
            int read;
            while ((read = in.read(buf)) != -1) {
                out.write(buf, 0, read);
                sizeBytes += read;
            }
        } catch (IOException | RuntimeException err) {
            outFile.delete();
            throw err;
        }

        double durationSec = probeDuration(outFile);
        JSONObject obj = new JSONObject();
        try {
            obj.put("id", id);
            obj.put("title", stripExt(filename));
            obj.put("filename", filename);
            obj.put("mimeType", mimeType);
            obj.put("durationSeconds", durationSec);
            obj.put("sizeBytes", sizeBytes);
            obj.put("nativeFilePath", relPath);
        } catch (Exception ignored) {}
        return obj;
    }

    private static String queryDisplayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return cursor.getString(idx);
            }
        } catch (Exception ignored) {}
        String last = uri.getLastPathSegment();
        return last != null ? last : "audio.mp3";
    }

    private static double probeDuration(File file) {
        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(file.getAbsolutePath());
            String durMs = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (durMs != null) {
                return Math.round((Double.parseDouble(durMs) / 1000.0) * 100.0) / 100.0;
            }
        } catch (Exception ignored) {
        } finally {
            try { mmr.release(); } catch (Exception ignored) {}
        }
        return 0.0;
    }

    private static String stripExt(String name) {
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        return base.replace('_', ' ').replace('-', ' ').trim();
    }

    private static String extensionFrom(String mime, String filename) {
        String lower = mime.toLowerCase(Locale.ROOT);
        if (lower.contains("mp4") || lower.contains("m4a")) return "m4a";
        if (lower.contains("ogg")) return "ogg";
        if (lower.contains("opus")) return "opus";
        if (lower.contains("wav")) return "wav";
        if (lower.contains("aac")) return "aac";
        if (lower.contains("flac")) return "flac";
        int dot = filename.lastIndexOf('.');
        if (dot >= 0 && dot < filename.length() - 1) {
            return filename.substring(dot + 1).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        }
        return "mp3";
    }

    @PluginMethod
    public void takePendingImports(PluginCall call) {
        JSArray arr = new JSArray();
        synchronized (MusicImportPlugin.class) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING, "[]");
            prefs.edit().remove(KEY_PENDING).apply();
            try {
                JSONArray parsed = new JSONArray(raw);
                for (int i = 0; i < parsed.length(); i++) {
                    arr.put(JSObject.fromJSONObject(parsed.getJSONObject(i)));
                }
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("items", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void peekPendingImports(PluginCall call) {
        JSArray arr = new JSArray();
        synchronized (MusicImportPlugin.class) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING, "[]");
            try {
                JSONArray parsed = new JSONArray(raw);
                for (int i = 0; i < parsed.length(); i++) {
                    arr.put(JSObject.fromJSONObject(parsed.getJSONObject(i)));
                }
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("items", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void ackPendingImports(PluginCall call) {
        JSArray idsArr = call.getArray("ids");
        JSArray discardArr = call.getArray("discardPaths");
        Set<String> ackIds = new HashSet<>();
        if (idsArr != null) {
            for (int i = 0; i < idsArr.length(); i++) {
                try { ackIds.add(idsArr.getString(i)); } catch (Exception ignored) {}
            }
        }
        synchronized (MusicImportPlugin.class) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (ackIds.isEmpty()) {
                prefs.edit().remove(KEY_PENDING).apply();
            } else {
                JSONArray kept = new JSONArray();
                try {
                    JSONArray parsed = new JSONArray(prefs.getString(KEY_PENDING, "[]"));
                    for (int i = 0; i < parsed.length(); i++) {
                        JSONObject item = parsed.getJSONObject(i);
                        if (!ackIds.contains(item.optString("id"))) kept.put(item);
                    }
                } catch (Exception ignored) {}
                if (kept.length() == 0) prefs.edit().remove(KEY_PENDING).apply();
                else prefs.edit().putString(KEY_PENDING, kept.toString()).apply();
            }
        }
        if (discardArr != null) {
            File audioDir = new File(getContext().getFilesDir(), "audio");
            for (int i = 0; i < discardArr.length(); i++) {
                try {
                    String rel = discardArr.getString(i);
                    if (rel != null && rel.startsWith("audio/")) {
                        File target = new File(getContext().getFilesDir(), rel);
                        if (isInsideDir(audioDir, target) && target.exists()) target.delete();
                    }
                } catch (Exception ignored) {}
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void hasAudioFile(PluginCall call) {
        String rel = call.getString("relativePath");
        if (rel == null || !rel.startsWith("audio/")) {
            JSObject ret = new JSObject();
            ret.put("exists", false);
            call.resolve(ret);
            return;
        }
        try {
            File audioDir = new File(getContext().getFilesDir(), "audio");
            File target = new File(getContext().getFilesDir(), rel);
            boolean exists = isInsideDir(audioDir, target) && target.isFile() && target.length() > 0;
            JSObject ret = new JSObject();
            ret.put("exists", exists);
            call.resolve(ret);
        } catch (IOException e) {
            JSObject ret = new JSObject();
            ret.put("exists", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void listAudioFiles(PluginCall call) {
        JSArray arr = new JSArray();
        File audioDir = new File(getContext().getFilesDir(), "audio");
        if (audioDir.exists() && audioDir.isDirectory()) {
            File[] files = audioDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    if (f.isFile()) arr.put("audio/" + f.getName());
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("files", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void deleteAudioFile(PluginCall call) {
        String rel = call.getString("relativePath");
        if (rel != null && rel.startsWith("audio/")) {
            try {
                File audioDir = new File(getContext().getFilesDir(), "audio");
                File target = new File(getContext().getFilesDir(), rel);
                if (!isInsideDir(audioDir, target)) {
                    call.reject("Invalid relativePath");
                    return;
                }
                if (target.exists()) target.delete();
            } catch (IOException e) {
                call.reject("Invalid relativePath");
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void clearAllAudioFiles(PluginCall call) {
        File audioDir = new File(getContext().getFilesDir(), "audio");
        if (audioDir.exists() && audioDir.isDirectory()) {
            File[] files = audioDir.listFiles();
            if (files != null) {
                for (File f : files) f.delete();
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void saveAudioFile(PluginCall call) {
        String rawTrackId = call.getString("trackId");
        String rawExt = call.getString("ext", "mp3");
        String base64 = call.getString("base64");
        if (rawTrackId == null || base64 == null) {
            call.reject("Missing trackId or base64");
            return;
        }
        String trackId = rawTrackId.replaceAll("[^a-zA-Z0-9_-]", "");
        String ext = (rawExt != null ? rawExt : "mp3").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        if (trackId.isEmpty() || ext.isEmpty() || ext.length() > 10) {
            call.reject("Invalid trackId or ext");
            return;
        }
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            File audioDir = new File(getContext().getFilesDir(), "audio");
            if (!audioDir.exists()) audioDir.mkdirs();
            String rel = "audio/" + trackId + "." + ext;
            File out = new File(getContext().getFilesDir(), rel);
            if (!isInsideDir(audioDir, out)) {
                call.reject("Invalid audio file path");
                return;
            }
            try (FileOutputStream fos = new FileOutputStream(out)) {
                fos.write(data);
            }
            JSObject ret = new JSObject();
            ret.put("nativeFilePath", rel);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed saving audio file", e);
        }
    }

    @PluginMethod
    public void getAudioFileUri(PluginCall call) {
        String rel = call.getString("relativePath");
        if (rel == null) {
            call.reject("Missing relativePath");
            return;
        }
        try {
            File audioDir = new File(getContext().getFilesDir(), "audio");
            File target = new File(getContext().getFilesDir(), rel);
            if (!isInsideDir(audioDir, target)) {
                call.reject("Invalid relativePath");
                return;
            }
            JSObject ret = new JSObject();
            ret.put("uri", Uri.fromFile(target).toString());
            call.resolve(ret);
        } catch (IOException e) {
            call.reject("Invalid relativePath");
        }
    }

    @PluginMethod
    public void exportMusicBundleZip(PluginCall call) {
        String manifestJson = call.getString("manifestJson");
        String filename = safeFilename(call.getString("filename", "kohei-music-bundle.zip"), "kohei-music-bundle.zip");
        String language = call.getString("language", "en");
        JSArray tracks = call.getArray("tracks");
        if (manifestJson == null) {
            call.reject("Missing manifestJson");
            return;
        }
        if (!(getActivity() instanceof MainActivity)) {
            call.reject("No file picker available");
            return;
        }

        ExportStore.IO.execute(() -> {
            try {
                File cacheDir = getContext().getCacheDir();
                File tmpZip = new File(cacheDir, filename);
                if (!isInsideDir(cacheDir, tmpZip)) {
                    call.reject("Invalid export filename");
                    return;
                }
                File audioDir = new File(getContext().getFilesDir(), "audio");
                int count = 0;
                try (ZipOutputStream zos = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(tmpZip)))) {
                    zos.setLevel(0); // STORE for fast lossless audio bundling
                    zos.putNextEntry(new ZipEntry("manifest.json"));
                    byte[] manifestBytes = manifestJson.getBytes(StandardCharsets.UTF_8);
                    zos.write(manifestBytes);
                    zos.closeEntry();

                    if (tracks != null) {
                        for (int i = 0; i < tracks.length(); i++) {
                            JSONObject t = tracks.getJSONObject(i);
                            String rel = t.optString("nativeFilePath", "");
                            String entryName = t.optString("entryName", "");
                            if (rel.isEmpty() || entryName.isEmpty() || !isSafeZipEntryName(entryName)) continue;
                            File f = new File(getContext().getFilesDir(), rel);
                            if (!isInsideDir(audioDir, f) || !f.exists()) continue;
                            zos.putNextEntry(new ZipEntry(entryName));
                            try (BufferedInputStream bis = new BufferedInputStream(new FileInputStream(f))) {
                                byte[] buf = new byte[16384];
                                int len;
                                while ((len = bis.read(buf)) != -1) zos.write(buf, 0, len);
                            }
                            zos.closeEntry();
                            count++;
                        }
                    }
                }

                long zipLen = tmpZip.length();
                if ("it".equals(language) || "en".equals(language)) {
                    getContext().getSharedPreferences(ExportStore.PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString("language", language)
                        .apply();
                }
                if (!(getActivity() instanceof MainActivity)) {
                    tmpZip.delete();
                    call.reject("No file picker available");
                    return;
                }
                final MainActivity activity = (MainActivity) getActivity();
                final ExportStore store = new ExportStore(getContext().getApplicationContext());
                final ExportStore.Pending pending = store.stageFile("zip", filename, tmpZip);
                tmpZip.delete();
                final String id = pending.id;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/zip");
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                final int finalCount = count;
                ExportPlugin.registerPendingCall(id, call);
                store.beginPicker(id);
                activity.launchExportPicker(intent, (error) -> {
                    Log.e(TAG, "could not open file picker", error);
                    ExportPlugin.removePendingCall(id);
                    store.takeInflight();
                    store.forget(id);
                    call.reject("No file picker available: " + error.getClass().getSimpleName() + ": " + error.getMessage());
                });
                Log.i(TAG, "Staged music bundle zip (" + finalCount + " tracks, " + zipLen + " bytes)");
            } catch (Exception e) {
                call.reject("Failed creating music bundle zip", e);
            }
        });
    }

    @PluginMethod
    public void importMusicBundleZip(PluginCall call) {
        String base64 = call.getString("base64");
        JSArray existingArr = call.getArray("existingTrackIds");
        if (base64 == null) {
            call.reject("Missing base64");
            return;
        }
        Set<String> existingIds = new HashSet<>();
        if (existingArr != null) {
            for (int i = 0; i < existingArr.length(); i++) {
                try { existingIds.add(existingArr.getString(i)); } catch (Exception ignored) {}
            }
        }

        ExportStore.IO.execute(() -> {
            try {
                byte[] zipBytes = Base64.decode(base64, Base64.DEFAULT);
                String manifestJson = null;
                JSArray importedTracks = new JSArray();
                File audioDir = new File(getContext().getFilesDir(), "audio");
                if (!audioDir.exists()) audioDir.mkdirs();

                List<File> writtenFiles = new ArrayList<>();
                try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
                    ZipEntry entry;
                    byte[] buf = new byte[16384];
                    int entryCount = 0;
                    long totalExtractedBytes = 0L;
                    while ((entry = zis.getNextEntry()) != null) {
                        entryCount++;
                        if (entryCount > MAX_ZIP_ENTRIES) {
                            throw new IOException("ZIP archive exceeds maximum entry count");
                        }
                        if (entry.isDirectory()) {
                            zis.closeEntry();
                            continue;
                        }
                        String name = entry.getName();
                        if (!isSafeZipEntryName(name)) {
                            throw new IOException("Unsafe ZIP entry name");
                        }
                        if ("manifest.json".equals(name)) {
                            ByteArrayOutputStream bos = new ByteArrayOutputStream();
                            int len;
                            int manifestRead = 0;
                            while ((len = zis.read(buf)) != -1) {
                                manifestRead += len;
                                totalExtractedBytes += len;
                                if (manifestRead > MAX_MANIFEST_BYTES || totalExtractedBytes > MAX_TOTAL_EXTRACTED_BYTES) {
                                    throw new IOException("manifest.json exceeds maximum allowed size");
                                }
                                bos.write(buf, 0, len);
                            }
                            manifestJson = bos.toString(StandardCharsets.UTF_8.name());
                        } else if (name.startsWith("audio/")) {
                            String filePart = name.substring("audio/".length());
                            if (filePart.isEmpty() || filePart.contains("/")) {
                                throw new IOException("Invalid audio entry path");
                            }
                            int dot = filePart.lastIndexOf('.');
                            String rawTrackId = dot > 0 ? filePart.substring(0, dot) : filePart;
                            String rawExt = dot > 0 && dot < filePart.length() - 1 ? filePart.substring(dot + 1) : "mp3";
                            String trackId = rawTrackId.replaceAll("[^a-zA-Z0-9_-]", "");
                            String ext = rawExt.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
                            if (trackId.isEmpty() || ext.isEmpty() || ext.length() > 10) {
                                throw new IOException("Invalid audio entry filename");
                            }
                            String relPath = "audio/" + trackId + "." + ext;
                            File outFile = new File(getContext().getFilesDir(), relPath);
                            if (!isInsideDir(audioDir, outFile)) {
                                throw new IOException("ZIP entry escapes audio directory");
                            }
                            boolean alreadyOnDisk = existingIds.contains(trackId) && outFile.isFile() && outFile.length() > 0;
                            if (!alreadyOnDisk) {
                                long sizeBytes = 0L;
                                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                    int len;
                                    while ((len = zis.read(buf)) != -1) {
                                        sizeBytes += len;
                                        totalExtractedBytes += len;
                                        if (sizeBytes > MAX_AUDIO_ENTRY_BYTES || totalExtractedBytes > MAX_TOTAL_EXTRACTED_BYTES) {
                                            outFile.delete();
                                            throw new IOException("Audio entry exceeds maximum allowed size");
                                        }
                                        fos.write(buf, 0, len);
                                    }
                                }
                                writtenFiles.add(outFile);
                                JSObject tr = new JSObject();
                                tr.put("trackId", trackId);
                                tr.put("nativeFilePath", relPath);
                                tr.put("sizeBytes", sizeBytes);
                                tr.put("durationSeconds", probeDuration(outFile));
                                importedTracks.put(tr);
                            }
                        }
                        zis.closeEntry();
                    }
                } catch (Exception zipError) {
                    for (File wf : writtenFiles) {
                        wf.delete();
                    }
                    throw zipError;
                }

                if (manifestJson == null) {
                    call.reject("Missing manifest.json");
                    return;
                }
                JSObject ret = new JSObject();
                ret.put("manifestJson", manifestJson);
                ret.put("importedTracks", importedTracks);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed importing music bundle zip", e);
            }
        });
    }
}
