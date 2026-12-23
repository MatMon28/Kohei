package app.kohei.diary;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "KoheiPlanImport")
public class PlanImportPlugin extends Plugin {
    private static final String TAG = "KoheiPlanImport";
    private static final String PREFS = "kohei_plan_import";
    private static final String KEY_PENDING = "pending_items";
    private static final int MAX_PLAN_BYTES = 2 * 1024 * 1024;
    private static PlanImportPlugin activeInstance;

    @Override
    public void load() {
        activeInstance = this;
    }

    public static void stageIncomingIntent(Context context, Intent intent, Bridge bridge) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        final Context appCtx = context.getApplicationContext();

        if (Intent.ACTION_VIEW.equals(action)) {
            Uri uri = intent.getData();
            if (uri == null) return;
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.ROOT) : "";

            if ("kohei".equals(scheme) && "plan".equals(host)) {
                final String raw = uri.toString();
                clearIntent(intent);
                ExportStore.IO.execute(() -> persistAndNotify(appCtx, raw, bridge));
                return;
            }

            if ("content".equals(scheme) || "file".equals(scheme)) {
                clearIntent(intent);
                ExportStore.IO.execute(() -> {
                    try {
                        String text = readBoundedUtf8(appCtx, uri);
                        if (hasPlanFileMarker(text)) {
                            persistAndNotify(appCtx, text, bridge);
                        }
                    } catch (Exception e) {
                        Log.w(TAG, "Failed staging viewed plan URI: " + uri, e);
                    }
                });
            }
            return;
        }

        if (Intent.ACTION_SEND.equals(action)) {
            String type = intent.getType() != null ? intent.getType().toLowerCase(Locale.ROOT) : "";

            if (type.startsWith("text/plain")) {
                CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                String text = extra != null ? extra.toString() : null;
                if (hasPlanTextMarker(text)) {
                    final String raw = text;
                    clearIntent(intent);
                    ExportStore.IO.execute(() -> persistAndNotify(appCtx, raw, bridge));
                }
                return;
            }

            if (type.startsWith("application/json") || type.startsWith("application/octet-stream")) {
                Uri streamUri = getParcelableUri(intent, Intent.EXTRA_STREAM);
                if (streamUri == null) return;
                clearIntent(intent);
                ExportStore.IO.execute(() -> {
                    try {
                        String text = readBoundedUtf8(appCtx, streamUri);
                        if (hasPlanFileMarker(text)) {
                            persistAndNotify(appCtx, text, bridge);
                        }
                    } catch (Exception e) {
                        Log.w(TAG, "Failed staging shared plan URI: " + streamUri, e);
                    }
                });
            }
        }
    }

    private static void clearIntent(Intent intent) {
        intent.setAction(Intent.ACTION_MAIN);
        intent.setData(null);
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_STREAM);
    }

    private static boolean hasPlanFileMarker(String text) {
        if (text == null || text.trim().isEmpty()) return false;
        return text.contains("\"kohei-plan\"") || text.contains("KP1:") || text.contains("KP1U:");
    }

    private static boolean hasPlanTextMarker(String text) {
        if (text == null || text.trim().isEmpty()) return false;
        return text.contains("kohei://plan")
            || text.contains("#plan=")
            || text.contains("?plan=")
            || text.contains("KP1:")
            || text.contains("KP1U:")
            || text.contains("\"kohei-plan\"");
    }

    private static String readBoundedUtf8(Context context, Uri uri) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buf)) != -1) {
                total += read;
                if (total > MAX_PLAN_BYTES) {
                    throw new IOException("Plan payload exceeds maximum allowed size");
                }
                out.write(buf, 0, read);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }

    private static void persistAndNotify(Context appCtx, String raw, Bridge bridge) {
        if (raw == null || raw.trim().isEmpty()) return;
        JSONObject item = new JSONObject();
        try {
            item.put("id", UUID.randomUUID().toString());
            item.put("raw", raw.trim());
        } catch (Exception e) {
            Log.w(TAG, "Failed creating pending plan item", e);
            return;
        }

        synchronized (PlanImportPlugin.class) {
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray existing;
            try {
                existing = new JSONArray(prefs.getString(KEY_PENDING, "[]"));
            } catch (Exception e) {
                existing = new JSONArray();
            }
            existing.put(item);
            prefs.edit().putString(KEY_PENDING, existing.toString()).apply();
        }

        if (activeInstance != null) {
            activeInstance.notifyListeners("planImportPending", new JSObject());
        } else if (bridge != null) {
            bridge.triggerWindowJSEvent("koheiPlanImportPending");
        }
    }

    @SuppressWarnings("deprecation")
    private static Uri getParcelableUri(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(key, Uri.class);
        }
        return intent.getParcelableExtra(key);
    }

    @PluginMethod
    public void peekPendingImports(PluginCall call) {
        JSArray arr = new JSArray();
        synchronized (PlanImportPlugin.class) {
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
        Set<String> ackIds = new HashSet<>();
        if (idsArr != null) {
            for (int i = 0; i < idsArr.length(); i++) {
                try {
                    String id = idsArr.getString(i);
                    if (id != null && !id.isEmpty()) ackIds.add(id);
                } catch (Exception ignored) {}
            }
        }
        synchronized (PlanImportPlugin.class) {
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
        call.resolve();
    }
}
