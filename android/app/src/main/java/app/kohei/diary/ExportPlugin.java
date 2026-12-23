package app.kohei.diary;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Local Capacitor plugin for reliable file save (SAF create-document picker via {@link ExportStore})
 * and file share ({@link FileProvider} + Android chooser) for Kohei backups, Excel, and PDF exports.
 */
@CapacitorPlugin(name = "KoheiExport")
public class ExportPlugin extends Plugin {
    private static final Map<String, PluginCall> CALLS = new ConcurrentHashMap<>();
    private static final long SHARED_MAX_AGE_MS = 60L * 60L * 1000L;
    private static final String KEY_LANGUAGE = "language";

    static void registerPendingCall(String id, PluginCall call) {
        if (id != null && call != null) CALLS.put(id, call);
    }

    static void removePendingCall(String id) {
        if (id != null) CALLS.remove(id);
    }

    private static String localDate() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private static String safeFilename(String requested, String fallback) {
        if (requested == null || requested.trim().isEmpty()) return fallback;
        String clean = requested.replaceAll("[^a-zA-Z0-9._-]", "_");
        return clean.length() > 120 ? fallback : clean;
    }

    private static String mimeType(String kind) {
        switch (kind) {
            case "json": return "application/json";
            case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "zip": return "application/zip";
            case "pdf": return "application/pdf";
            default: return "text/plain";
        }
    }

    private void rememberLanguage(PluginCall call) {
        String lang = call.getString("language");
        if ("it".equals(lang) || "en".equals(lang)) {
            getContext().getSharedPreferences(ExportStore.PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_LANGUAGE, lang)
                .apply();
        }
    }

    @PluginMethod
    public void exportFile(PluginCall call) {
        rememberLanguage(call);
        String encoded = call.getString("base64");
        String kind = call.getString("kind", "xlsx");
        if (encoded == null || encoded.length() > ExportStore.MAX_BYTES / 3 * 4 + 16 || !ExportStore.isKind(kind)) {
            call.reject("Invalid export");
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(encoded, Base64.DEFAULT);
        } catch (IllegalArgumentException error) {
            call.reject("Invalid export: the data is not valid base64");
            return;
        }
        call.getData().remove("base64");
        startExport(call, kind, bytes, safeFilename(call.getString("filename"), "kohei-export." + kind));
    }

    @PluginMethod
    public void exportBackup(PluginCall call) {
        rememberLanguage(call);
        String json = call.getString("json");
        if (json == null || json.trim().isEmpty()) {
            call.reject("Missing backup");
            return;
        }
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        call.getData().remove("json");
        startExport(call, "json", bytes,
            safeFilename(call.getString("filename"), "kohei_backup_" + localDate() + ".json"));
    }

    private void startExport(PluginCall call, String kind, byte[] bytes, String filename) {
        if (bytes.length == 0) {
            call.reject("Nothing to export");
            return;
        }
        if (bytes.length > ExportStore.MAX_BYTES) {
            call.reject("Export too large");
            return;
        }
        ExportStore store = new ExportStore(getContext());
        final ExportStore.Pending pending;
        try {
            pending = store.stage(kind, filename, bytes);
        } catch (IOException | RuntimeException error) {
            Log.e(ExportStore.TAG, "staging failed", error);
            call.reject("Could not prepare the export: stage " + error.getClass().getSimpleName() + ": " + error.getMessage());
            return;
        }
        if (!(getActivity() instanceof MainActivity)) {
            store.forget(pending.id);
            call.reject("No file picker available");
            return;
        }
        Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mimeType(kind))
            .putExtra(Intent.EXTRA_TITLE, filename);
        CALLS.put(pending.id, call);
        store.beginPicker(pending.id);
        ((MainActivity) getActivity()).launchExportPicker(save, error -> {
            Log.e(ExportStore.TAG, "could not open the file picker", error);
            CALLS.remove(pending.id);
            store.takeInflight();
            store.forget(pending.id);
            call.reject("No file picker available: " + error.getClass().getSimpleName() + ": " + error.getMessage());
        });
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        rememberLanguage(call);
        String kind = call.getString("kind", "xlsx");
        if (!ExportStore.isKind(kind)) {
            call.reject("Invalid share: unsupported kind");
            return;
        }
        String text = call.getString("text");
        String encoded = call.getString("base64");
        byte[] bytes;
        if (text != null) {
            bytes = text.getBytes(StandardCharsets.UTF_8);
        } else {
            if (encoded == null || encoded.length() > ExportStore.MAX_BYTES / 3 * 4 + 16) {
                call.reject("Invalid share");
                return;
            }
            try {
                bytes = Base64.decode(encoded, Base64.DEFAULT);
            } catch (IllegalArgumentException error) {
                call.reject("Invalid share: the data is not valid base64");
                return;
            }
        }
        call.getData().remove("base64");
        call.getData().remove("text");
        if (bytes.length == 0) {
            call.reject("Nothing to share");
            return;
        }
        if (bytes.length > ExportStore.MAX_BYTES) {
            call.reject("File too large to share");
            return;
        }
        String filename = safeFilename(call.getString("filename"), "kohei-export." + kind);
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No share sheet available");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "shared");
            File[] old = dir.listFiles();
            if (old != null) {
                long now = System.currentTimeMillis();
                for (File f : old) {
                    if (now - f.lastModified() > SHARED_MAX_AGE_MS) {
                        if (f.isDirectory()) {
                            File[] nested = f.listFiles();
                            if (nested != null) {
                                for (File nf : nested) nf.delete();
                            }
                        }
                        f.delete();
                    }
                }
            }
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("could not create " + dir);
            File batchDir = new File(dir, UUID.randomUUID().toString());
            if (!batchDir.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) {
                throw new IOException("Invalid share path");
            }
            if (!batchDir.isDirectory() && !batchDir.mkdirs()) throw new IOException("could not create " + batchDir);
            File file = new File(batchDir, filename);
            if (!file.getCanonicalPath().startsWith(batchDir.getCanonicalPath() + File.separator)) {
                throw new IOException("Invalid share path");
            }
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
                out.getFD().sync();
            }
            if (file.length() != bytes.length) {
                throw new IOException("wrote " + file.length() + " of " + bytes.length + " bytes");
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(mimeType(kind))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_SUBJECT, filename)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(filename, uri));
            Intent chooser = Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            final int size = bytes.length;
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(chooser);
                    JSObject done = new JSObject();
                    done.put("bytes", size);
                    call.resolve(done);
                } catch (RuntimeException error) {
                    Log.e(ExportStore.TAG, "could not open the share sheet", error);
                    call.reject("No share sheet available: " + error.getClass().getSimpleName() + ": " + error.getMessage());
                }
            });
        } catch (IOException | RuntimeException error) {
            Log.e(ExportStore.TAG, "could not prepare the shared file", error);
            call.reject("Could not prepare the file to share: " + error.getClass().getSimpleName() + ": " + error.getMessage());
        }
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        rememberLanguage(call);
        String text = call.getString("text");
        if (text == null || text.trim().isEmpty()) {
            call.reject("Nothing to share");
            return;
        }
        String title = call.getString("title");
        call.getData().remove("text");
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No share sheet available");
            return;
        }
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, text);
        if (title != null && !title.trim().isEmpty()) {
            send.putExtra(Intent.EXTRA_SUBJECT, title);
        }
        Intent chooser = Intent.createChooser(send, null);
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(chooser);
                call.resolve(new JSObject());
            } catch (RuntimeException error) {
                Log.e(ExportStore.TAG, "could not open the share sheet", error);
                call.reject("No share sheet available: " + error.getClass().getSimpleName() + ": " + error.getMessage());
            }
        });
    }

    @PluginMethod
    public void takeLastExport(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("exports", new ExportStore(getContext()).takeLast());
            call.resolve(result);
        } catch (RuntimeException error) {
            call.reject("Could not read the last export");
        }
    }

    static void deliver(Context context, Bridge bridge, ExportStore.Outcome outcome) {
        if (outcome == null) return;
        PluginCall call = CALLS.remove(outcome.id);
        if (call != null) {
            try {
                if (ExportStore.Outcome.CANCELLED.equals(outcome.status)) {
                    JSObject cancelled = new JSObject();
                    cancelled.put("cancelled", true);
                    call.resolve(cancelled);
                } else if (ExportStore.Outcome.SAVED.equals(outcome.status)) {
                    JSObject done = new JSObject();
                    done.put("bytes", outcome.bytes);
                    call.resolve(done);
                } else {
                    call.reject(outcome.detail != null ? outcome.detail : "Could not write the selected file");
                }
            } catch (RuntimeException error) {
                Log.e(ExportStore.TAG, "could not answer the web layer", error);
            }
            return;
        }
        if (ExportStore.Outcome.CANCELLED.equals(outcome.status)) return;
        new ExportStore(context).addLast(outcome);
        toast(context, outcome);
        PluginHandle handle = bridge != null ? bridge.getPlugin("KoheiExport") : null;
        if (handle != null && handle.getInstance() instanceof ExportPlugin) {
            ((ExportPlugin) handle.getInstance()).notifyListeners("exportFinished", new JSObject());
        }
    }

    private static void toast(Context context, ExportStore.Outcome outcome) {
        SharedPreferences prefs = context.getSharedPreferences(ExportStore.PREFS, Context.MODE_PRIVATE);
        String savedLang = prefs.getString(KEY_LANGUAGE, null);
        boolean italian = "it".equals(savedLang)
            || (savedLang == null && "it".equals(Locale.getDefault().getLanguage()));
        boolean saved = ExportStore.Outcome.SAVED.equals(outcome.status);
        String text = saved
            ? (italian ? "File salvato" : "File saved") + (outcome.filename != null ? ": " + outcome.filename : "") + " (" + outcome.bytes + " B)"
            : (italian ? "Esportazione non riuscita. Apri Impostazioni > Backup per i dettagli." : "Export failed. Open Settings > Backup & export for details.");
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(context, text, Toast.LENGTH_LONG).show());
    }
}
