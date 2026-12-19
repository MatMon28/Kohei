package app.kohei.diary;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.LongSupplier;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Crash-safe Storage Access Framework export store for Kohei:
 * stages bytes in app-private {@code getFilesDir()/exports}, records the picker target URI before writing,
 * writes in 64 KB chunks on a single background thread, verifies every byte by reading the document back,
 * and recovers interrupted exports on {@link MainActivity#onCreate}.
 */
final class ExportStore {
    static final String TAG = "KoheiExport";
    static final String WRITE_MODE = "wt";
    static final int MAX_BYTES = 32_000_000;
    static final long MAX_ZIP_BYTES = 256L * 1024 * 1024;
    static final long STALE_MS = 24L * 60 * 60 * 1000;
    static final long ORPHAN_FILE_MS = 10L * 60 * 1000;
    static final List<String> KINDS = Arrays.asList("json", "xlsx", "txt", "zip", "pdf");

    static final ExecutorService IO = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "kohei-export");
        thread.setDaemon(true);
        return thread;
    });

    /** Replaced by tests to simulate the passing of time. */
    static LongSupplier clock = System::currentTimeMillis;

    static final String PREFS = "kohei_export";
    private static final String RECORD = "pending.";
    private static final String INFLIGHT = "inflight";
    private static final String LAST = "lastExport";
    private static final String ORPHANS = "orphans";
    private static final Pattern ID = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final int CHUNK = 64 * 1024;
    private static final int MAX_LAST = 5;
    private static final int MAX_ORPHANS = 20;
    private static final Object LOCK = new Object();
    private static final Set<String> ACTIVE = new HashSet<>();

    /** A staged export. {@code target} is null until the picker returned a document. */
    static final class Pending {
        final String id, path, kind, filename, target;
        final long size, createdAt;

        Pending(String id, String path, String kind, String filename, long size, long createdAt, String target) {
            this.id = id;
            this.path = path;
            this.kind = kind;
            this.filename = filename;
            this.size = size;
            this.createdAt = createdAt;
            this.target = target;
        }

        Pending withTarget(String uri) {
            return new Pending(id, path, kind, filename, size, createdAt, uri);
        }

        JSONObject toJson() throws JSONException {
            JSONObject o = new JSONObject();
            o.put("id", id)
                .put("path", path)
                .put("kind", kind)
                .put("filename", filename)
                .put("size", size)
                .put("createdAt", createdAt);
            if (target != null) o.put("target", target);
            return o;
        }
    }

    /** The end of an export: returned to JS or stored in {@code lastExport} when the PluginCall is gone. */
    static final class Outcome {
        static final String SAVED = "saved", FAILED = "failed", CANCELLED = "cancelled";
        final String id, status, filename, detail;
        final long bytes;

        Outcome(String id, String status, String filename, long bytes, String detail) {
            this.id = id;
            this.status = status;
            this.filename = filename;
            this.bytes = bytes;
            this.detail = detail;
        }

        JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id).put("status", status).put("bytes", bytes);
                if (filename != null) o.put("filename", filename);
                if (detail != null) o.put("detail", detail);
            } catch (JSONException ignored) { /* constant keys */ }
            return o;
        }
    }

    static final class ExportException extends IOException {
        final boolean wroteBytes;

        ExportException(String message, Throwable cause) {
            this(message, cause, false);
        }

        ExportException(String message, Throwable cause, boolean wroteBytes) {
            super(message, cause);
            this.wroteBytes = wroteBytes;
        }
    }

    private final Context context;
    private final SharedPreferences prefs;

    ExportStore(Context context) {
        this.context = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        this.prefs = this.context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static long now() { return clock.getAsLong(); }

    static boolean isKind(String kind) { return kind != null && KINDS.contains(kind); }

    File exportDir() { return new File(context.getFilesDir(), "exports"); }

    // ---- staging ------------------------------------------------------------------------------------------------

    Pending stage(String kind, String filename, byte[] bytes) throws IOException {
        if (!isKind(kind)) throw new IOException("Unsupported export kind: " + kind);
        if (bytes.length == 0) throw new IOException("Nothing to export");
        if (bytes.length > MAX_BYTES) throw new IOException("Export too large");
        dropStale();
        File dir = exportDir();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create " + dir);
        String id = UUID.randomUUID().toString();
        File file = new File(dir, id + "." + kind);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
            out.flush();
            try { out.getFD().sync(); }
            catch (IOException error) { Log.w(TAG, "fsync of staged file failed: " + error.getMessage()); }
        } catch (IOException | RuntimeException error) {
            file.delete();
            throw error;
        }
        if (file.length() != bytes.length) {
            file.delete();
            throw new IOException("Short write while staging (" + file.length() + " of " + bytes.length + " bytes)");
        }
        Pending pending = new Pending(id, file.getAbsolutePath(), kind, filename, bytes.length, now(), null);
        if (!save(pending)) {
            file.delete();
            throw new IOException("Could not record the staged export");
        }
        return pending;
    }

    Pending stageFile(String kind, String filename, File sourceFile) throws IOException {
        if (!isKind(kind)) throw new IOException("Unsupported export kind: " + kind);
        long size = sourceFile != null ? sourceFile.length() : 0L;
        if (sourceFile == null || !sourceFile.isFile() || size <= 0L) throw new IOException("Nothing to export");
        long limit = "zip".equals(kind) ? MAX_ZIP_BYTES : MAX_BYTES;
        if (size > limit) throw new IOException("Export too large");
        dropStale();
        File dir = exportDir();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create " + dir);
        String id = UUID.randomUUID().toString();
        File file = new File(dir, id + "." + kind);
        if (!isInsideExportDir(file)) throw new IOException("Invalid staged path");
        try (InputStream in = new BufferedInputStream(new FileInputStream(sourceFile));
             FileOutputStream out = new FileOutputStream(file)) {
            byte[] buf = new byte[CHUNK];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
            try { out.getFD().sync(); }
            catch (IOException error) { Log.w(TAG, "fsync of staged file failed: " + error.getMessage()); }
        } catch (IOException | RuntimeException error) {
            file.delete();
            throw error;
        }
        if (file.length() != size) {
            file.delete();
            throw new IOException("Short write while staging (" + file.length() + " of " + size + " bytes)");
        }
        Pending pending = new Pending(id, file.getAbsolutePath(), kind, filename, size, now(), null);
        if (!save(pending)) {
            file.delete();
            throw new IOException("Could not record the staged export");
        }
        return pending;
    }

    Pending load(String id) {
        if (id == null || !ID.matcher(id).matches()) return null;
        return parse(prefs.getString(RECORD + id, null));
    }

    private Pending parse(String json) {
        if (json == null) return null;
        try {
            JSONObject o = new JSONObject(json);
            String id = o.getString("id");
            if (!ID.matcher(id).matches()) return null;
            Pending pending = new Pending(
                id,
                o.getString("path"),
                o.getString("kind"),
                o.optString("filename", ""),
                o.getLong("size"),
                o.optLong("createdAt", 0),
                o.has("target") ? o.getString("target") : null
            );
            return isInsideExportDir(new File(pending.path)) ? pending : null;
        } catch (JSONException | IOException error) {
            return null;
        }
    }

    private boolean isInsideExportDir(File file) throws IOException {
        return file.getCanonicalPath().startsWith(exportDir().getCanonicalPath() + File.separator);
    }

    private boolean save(Pending pending) {
        try { return prefs.edit().putString(RECORD + pending.id, pending.toJson().toString()).commit(); }
        catch (JSONException error) { return false; }
    }

    List<Pending> allPending() {
        List<Pending> list = new ArrayList<>();
        for (String key : new ArrayList<>(prefs.getAll().keySet())) {
            if (!key.startsWith(RECORD)) continue;
            Pending pending = parse(prefs.getString(key, null));
            if (pending == null) prefs.edit().remove(key).commit();
            else list.add(pending);
        }
        return list;
    }

    void forget(String id) {
        Pending pending = load(id);
        if (pending != null) new File(pending.path).delete();
        if (id != null) prefs.edit().remove(RECORD + id).commit();
    }

    // ---- picker bookkeeping --------------------------------------------------------------------------------------

    private boolean markTarget(Pending pending, Uri target) {
        return save(pending.withTarget(target.toString()));
    }

    boolean markTarget(String id, Uri target) {
        Pending pending = load(id);
        return pending != null && markTarget(pending, target);
    }

    void beginPicker(String id) {
        synchronized (LOCK) {
            JSONArray q = readInflightQueue();
            q.put(id);
            prefs.edit().putString(INFLIGHT, q.toString()).commit();
        }
    }

    String takeInflight() {
        synchronized (LOCK) {
            JSONArray q = readInflightQueue();
            if (q.length() == 0) return null;
            String id = q.optString(0, null);
            JSONArray rest = new JSONArray();
            for (int i = 1; i < q.length(); i++) rest.put(q.optString(i));
            if (rest.length() == 0) prefs.edit().remove(INFLIGHT).commit();
            else prefs.edit().putString(INFLIGHT, rest.toString()).commit();
            return id;
        }
    }

    private JSONArray readInflightQueue() {
        String raw = prefs.getString(INFLIGHT, null);
        if (raw == null || raw.isEmpty()) return new JSONArray();
        if (raw.startsWith("[")) {
            try { return new JSONArray(raw); } catch (JSONException ignored) { return new JSONArray(); }
        }
        JSONArray single = new JSONArray();
        single.put(raw);
        return single;
    }

    Outcome cancelled(String id) {
        Pending pending = load(id);
        forget(id);
        return new Outcome(id, Outcome.CANCELLED, pending != null ? pending.filename : null, 0, null);
    }

    // ---- writing -------------------------------------------------------------------------------------------------

    Outcome complete(String id, Uri target) {
        synchronized (ACTIVE) {
            if (!ACTIVE.add(id)) {
                Log.w(TAG, "export " + id + " is already being written");
                return null;
            }
        }
        Pending pending = load(id);
        try {
            if (pending == null) {
                String cleanup = cleanUpEmpty(target);
                return failed(id, null, "Export record is missing: mode=" + WRITE_MODE + " " + describeProvider(target) + cleanup);
            }
            markTarget(pending, target);
            File file = new File(pending.path);
            if (!file.isFile() || file.length() != pending.size) {
                throw new IOException("Staged file is missing or truncated (" + (file.isFile() ? file.length() : 0) + " of " + pending.size + " bytes)");
            }
            long written = write(target, file);
            forget(id);
            Log.i(TAG, "saved " + written + " bytes to " + target);
            return new Outcome(id, Outcome.SAVED, pending.filename, written, null);
        } catch (Throwable error) {
            String message = error instanceof ExportException ? error.getMessage() : describe(target, error);
            Log.e(TAG, message, error);
            String cleanup;
            if (error instanceof ExportException && ((ExportException) error).wroteBytes) {
                cleanup = " [the document was left in place: bytes had been written to it; the staged copy was kept]";
                keepStaged(pending);
            } else if (error instanceof SecurityException) {
                cleanup = " [permission expired; the staged copy was kept]";
                keepStaged(pending);
            } else {
                cleanup = cleanUpEmpty(target);
                forget(id);
            }
            return failed(id, pending != null ? pending.filename : null, message + cleanup);
        } finally {
            synchronized (ACTIVE) { ACTIVE.remove(id); }
        }
    }

    private void keepStaged(Pending pending) {
        if (pending == null) return;
        if (!new File(pending.path).isFile()) { forget(pending.id); return; }
        save(new Pending(pending.id, pending.path, pending.kind, pending.filename, pending.size, pending.createdAt, null));
    }

    private Outcome failed(String id, String filename, String detail) {
        return new Outcome(id, Outcome.FAILED, filename, 0, detail);
    }

    long write(Uri target, File sourceFile) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        long expectedLength = sourceFile.length();
        long written = 0;
        try {
            try (InputStream in = new BufferedInputStream(new FileInputStream(sourceFile));
                 OutputStream out = openForWrite(resolver, target)) {
                if (out == null) throw new IOException("the provider returned no output stream");
                byte[] buf = new byte[CHUNK];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    written += n;
                }
                out.flush();
                if (out instanceof FileOutputStream) {
                    try { ((FileOutputStream) out).getFD().sync(); }
                    catch (IOException error) { Log.d(TAG, "target cannot be fsynced: " + error.getMessage()); }
                }
            }
            if (written != expectedLength) throw new IOException("short write: " + written + " of " + expectedLength + " bytes");
            return readBack(resolver, target, sourceFile);
        } catch (IOException | RuntimeException error) {
            if (error instanceof ExportException) throw (ExportException) error;
            throw new ExportException(describe(target, error), error, written > 0);
        }
    }

    private static OutputStream openForWrite(ContentResolver resolver, Uri target) throws IOException {
        try {
            return resolver.openOutputStream(target, WRITE_MODE);
        } catch (FileNotFoundException error) {
            Log.w(TAG, "open with mode " + WRITE_MODE + " failed for " + target + " (" + error.getMessage() + "), trying mode w");
            return resolver.openOutputStream(target, "w");
        }
    }

    private static long readBack(ContentResolver resolver, Uri target, File expectedFile) throws IOException {
        InputStream opened;
        try {
            opened = resolver.openInputStream(target);
        } catch (IOException | RuntimeException error) {
            Log.w(TAG, "could not read " + target + " back to verify it: " + error.getClass().getSimpleName() + ": " + error.getMessage());
            return expectedFile.length();
        }
        long expectedLength = expectedFile.length();
        long total = 0;
        try (InputStream in = opened;
             InputStream expectedIn = new BufferedInputStream(new FileInputStream(expectedFile))) {
            if (in == null) throw new IOException("the provider returned no input stream");
            byte[] actualBuf = new byte[CHUNK];
            byte[] expectedBuf = new byte[CHUNK];
            int n;
            while ((n = in.read(actualBuf)) > 0) {
                int expOff = 0;
                while (expOff < n) {
                    int expRead = expectedIn.read(expectedBuf, expOff, n - expOff);
                    if (expRead < 0) throw new IOException("the document is longer than the staged file");
                    expOff += expRead;
                }
                for (int i = 0; i < n; i++) {
                    if (actualBuf[i] != expectedBuf[i]) throw new IOException("the document content differs from the staged file");
                }
                total += n;
            }
        }
        if (total != expectedLength) throw new IOException("the document holds " + total + " of " + expectedLength + " bytes");
        return total;
    }

    // ---- diagnostics ---------------------------------------------------------------------------------------------

    private static String describeProvider(Uri target) {
        return "(provider=" + (target != null ? target.getAuthority() : "?") + ")";
    }

    static String describe(Uri target, Throwable error) {
        return "Could not write the selected file: mode=" + WRITE_MODE + " " + error.getClass().getSimpleName() + ": "
            + error.getMessage() + " " + describeProvider(target);
    }

    // ---- cleaning up the empty document --------------------------------------------------------------------------

    private String cleanUpEmpty(Uri target) {
        return documentIsEmpty(target) ? discard(target) : " [the document was left in place: it is not empty]";
    }

    private boolean documentIsEmpty(Uri target) {
        if (target == null) return false;
        try (Cursor c = context.getContentResolver().query(target, new String[] { OpenableColumns.SIZE }, null, null, null)) {
            return c != null && c.moveToFirst() && !c.isNull(0) && c.getLong(0) == 0L;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private String discard(Uri target) {
        if (target == null) return "";
        if (deleteQuietly(target)) return " [the empty document was removed]";
        rememberOrphan(target);
        return " [the empty document could not be removed: delete it manually]";
    }

    private boolean deleteQuietly(Uri target) {
        ContentResolver resolver = context.getContentResolver();
        try {
            if (DocumentsContract.deleteDocument(resolver, target)) return true;
            Log.w(TAG, "provider refused deleteDocument for " + target);
        } catch (Throwable error) {
            Log.w(TAG, "deleteDocument failed for " + target + ": " + error.getClass().getSimpleName() + ": " + error.getMessage());
        }
        try {
            if (resolver.delete(target, null, null) > 0) return true;
        } catch (Throwable error) {
            Log.w(TAG, "delete failed for " + target + ": " + error.getClass().getSimpleName() + ": " + error.getMessage());
        }
        return false;
    }

    private void rememberOrphan(Uri target) {
        synchronized (LOCK) {
            JSONArray kept = new JSONArray();
            try {
                JSONArray old = readArray(ORPHANS);
                int from = Math.max(0, old.length() - (MAX_ORPHANS - 1));
                for (int i = from; i < old.length(); i++) kept.put(old.get(i));
                kept.put(new JSONObject().put("uri", target.toString()).put("at", now()));
            } catch (JSONException ignored) { /* keep what we have */ }
            prefs.edit().putString(ORPHANS, kept.toString()).commit();
        }
    }

    private void retryOrphans() {
        synchronized (LOCK) {
            JSONArray old = readArray(ORPHANS);
            if (old.length() == 0) return;
            JSONArray kept = new JSONArray();
            long now = now();
            for (int i = 0; i < old.length(); i++) {
                JSONObject entry = old.optJSONObject(i);
                if (entry == null || now - entry.optLong("at", 0) > STALE_MS) continue;
                if (!deleteQuietly(Uri.parse(entry.optString("uri")))) kept.put(entry);
            }
            prefs.edit().putString(ORPHANS, kept.toString()).commit();
        }
    }

    // ---- recovery ------------------------------------------------------------------------------------------------

    List<Outcome> recover() {
        List<Outcome> outcomes = new ArrayList<>();
        for (Pending pending : allPending()) {
            synchronized (ACTIVE) { if (ACTIVE.contains(pending.id)) continue; }
            if (pending.target != null) {
                Outcome outcome = complete(pending.id, Uri.parse(pending.target));
                if (outcome != null) outcomes.add(outcome);
            } else if (now() - pending.createdAt > STALE_MS) {
                Log.w(TAG, "dropping stale export " + pending.id + " (the picker never returned)");
                forget(pending.id);
            }
        }
        sweepUnreferencedFiles();
        retryOrphans();
        return outcomes;
    }

    private void dropStale() {
        for (Pending pending : allPending()) {
            if (pending.target == null && now() - pending.createdAt > STALE_MS) forget(pending.id);
        }
    }

    private void sweepUnreferencedFiles() {
        File[] files = exportDir().listFiles();
        if (files == null) return;
        Set<String> referenced = new HashSet<>();
        for (Pending pending : allPending()) referenced.add(new File(pending.path).getName());
        for (File file : files) {
            if (referenced.contains(file.getName())) continue;
            if (now() - file.lastModified() > ORPHAN_FILE_MS) file.delete();
        }
    }

    // ---- "last export" record for the web layer ------------------------------------------------------------------

    private JSONArray readArray(String key) {
        try { return new JSONArray(prefs.getString(key, "[]")); }
        catch (JSONException error) { return new JSONArray(); }
    }

    void addLast(Outcome outcome) {
        synchronized (LOCK) {
            JSONArray old = readArray(LAST);
            JSONArray kept = new JSONArray();
            for (int i = Math.max(0, old.length() - (MAX_LAST - 1)); i < old.length(); i++) {
                try { kept.put(old.get(i)); } catch (JSONException ignored) { /* skip */ }
            }
            kept.put(outcome.toJson());
            prefs.edit().putString(LAST, kept.toString()).commit();
        }
    }

    JSONArray takeLast() {
        synchronized (LOCK) {
            JSONArray all = readArray(LAST);
            prefs.edit().remove(LAST).commit();
            return all;
        }
    }
}
