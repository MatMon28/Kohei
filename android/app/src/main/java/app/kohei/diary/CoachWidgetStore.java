package app.kohei.diary;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class CoachWidgetStore {
    public static final String PREFS_NAME = "kohei_coach_widgets_native";
    public static final String KEY_SNAPSHOT_JSON = "snapshot_json";
    public static final String KEY_SELECTED_GROUP_ID = "selected_group_id";
    public static final String KEY_TIMER_JSON = "timer_json";
    public static final String KEY_TIMER_DIRTY = "timer_dirty";
    public static final String KEY_MUSIC_STATE_JSON = "music_state_json";
    public static final String KEY_QUEUE_INDEX_MAP = "queue_index_map";
    public static final int MAX_SNAPSHOT_CHARS = 2 * 1024 * 1024;

    private static final Object LOCK = new Object();

    private static final String[] TONE_KEYS = {
        "FX", "PH", "SR", "VT", "PB", "HB", "UB", "SB", "BB", "MT", "COND", "DAILY", "OK", "FAIL"
    };
    private static final String[] TONE_PAL_KEYS = {
        "green", "rose", "sky", "peach", "gold", "lavender", "lavender", "magenta", "rose", "indigo", "teal", "sand", "green", "rose"
    };

    private CoachWidgetStore() {}

    public static final class ToneColors {
        public final int bg;
        public final int ink;
        public final int soft;
        public final int accent;
        public final int border;

        public ToneColors(int bg, int ink, int soft, int accent, int border) {
            this.bg = bg;
            this.ink = ink;
            this.soft = soft;
            this.accent = accent;
            this.border = border;
        }
    }

    private static SharedPreferences prefs(Context context) {
        Context app = context.getApplicationContext();
        return (app != null ? app : context).getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void saveSnapshot(Context context, String json) {
        if (context == null || json == null || json.isEmpty() || json.length() > MAX_SNAPSHOT_CHARS) {
            return;
        }
        final JSONObject incoming;
        try {
            incoming = new JSONObject(json);
        } catch (JSONException e) {
            return;
        }

        synchronized (LOCK) {
            SharedPreferences sp = prefs(context);
            SharedPreferences.Editor editor = sp.edit();
            editor.putString(KEY_SNAPSHOT_JSON, json);

            JSONArray groups = incoming.optJSONArray("groups");
            String currentGroupId = sp.getString(KEY_SELECTED_GROUP_ID, "");
            String resolvedGroupId = resolveValidGroupId(groups, currentGroupId, incoming.optString("defaultGroupId", ""));
            if (!resolvedGroupId.isEmpty()) {
                editor.putString(KEY_SELECTED_GROUP_ID, resolvedGroupId);
            } else {
                editor.remove(KEY_SELECTED_GROUP_ID);
            }

            JSONObject incomingTimer = incoming.optJSONObject("timer");
            if (incomingTimer != null) {
                boolean dirty = sp.getBoolean(KEY_TIMER_DIRTY, false);
                JSONObject storedTimer = parseObjectOrNull(sp.getString(KEY_TIMER_JSON, null));
                long storedUpdatedAt = storedTimer != null ? storedTimer.optLong("updatedAt", 0L) : 0L;
                long incomingUpdatedAt = incomingTimer.optLong("updatedAt", 0L);
                if (storedTimer == null || !dirty || incomingUpdatedAt >= storedUpdatedAt) {
                    editor.putString(KEY_TIMER_JSON, incomingTimer.toString());
                    editor.putBoolean(KEY_TIMER_DIRTY, false);
                }
            }

            editor.apply();
        }
    }

    public static JSONObject getSnapshot(Context context) {
        if (context == null) return new JSONObject();
        String raw = prefs(context).getString(KEY_SNAPSHOT_JSON, null);
        JSONObject parsed = parseObjectOrNull(raw);
        return parsed != null ? parsed : new JSONObject();
    }

    public static JSONObject getThemePalette(Context context) {
        JSONObject snap = getSnapshot(context);
        JSONObject theme = snap.optJSONObject("theme");
        if (theme != null && theme.optJSONObject("tones") != null) {
            return theme;
        }
        boolean isDark = false;
        if (context != null && context.getResources() != null) {
            Configuration cfg = context.getResources().getConfiguration();
            if (cfg != null) {
                isDark = (cfg.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            }
        }
        return buildClassicFallbackPalette(isDark);
    }

    public static JSONObject buildClassicFallbackPalette(boolean isDark) {
        JSONObject palette = new JSONObject();
        String canvas = isDark ? "#13151A" : "#EFE9DD";
        String card = isDark ? "#1B1E26" : "#FBF8F2";
        String inset = isDark ? "#232733" : "#EFE9DD";
        String border = isDark ? "#2A2F3D" : "#E2D9C8";
        String textPrimary = isDark ? "#EDEBE6" : "#24201C";
        String textMuted = isDark ? "#A2A8B6" : "#645C53";
        String textOnInk = isDark ? "#13151A" : "#EFE9DD";
        try {
            palette.put("themeId", "classic");
            palette.put("resolvedMode", isDark ? "dark" : "light");
            palette.put("isDark", isDark);
            palette.put("isMinimal", false);
            palette.put("isAngular", false);
            palette.put("isPop", false);
            palette.put("cardRadiusDp", 24);
            palette.put("innerRadiusDp", 16);
            palette.put("borderWidthDp", 1);
            palette.put("canvas", canvas);
            palette.put("card", card);
            palette.put("inset", inset);
            palette.put("border", border);
            palette.put("textPrimary", textPrimary);
            palette.put("textMuted", textMuted);
            palette.put("textOnInk", textOnInk);
            palette.put("outerBgArgb", isDark ? "#2E1B1E26" : "#2EFBF8F2");
            palette.put("outerBorderArgb", isDark ? "#1AEDEBE6" : "#1A24201C");

            JSONObject tones = new JSONObject();
            for (int i = 0; i < TONE_KEYS.length; i++) {
                String[] vals = classicPalValues(TONE_PAL_KEYS[i], isDark);
                JSONObject tone = new JSONObject();
                tone.put("bg", vals[0]);
                tone.put("border", vals[1]);
                tone.put("ink", vals[1]);
                tone.put("soft", vals[2]);
                tone.put("accent", vals[3]);
                tones.put(TONE_KEYS[i], tone);
            }
            JSONObject neutral = new JSONObject();
            neutral.put("bg", inset);
            neutral.put("border", border);
            neutral.put("ink", textPrimary);
            neutral.put("soft", card);
            neutral.put("accent", textPrimary);
            tones.put("NEUTRAL", neutral);
            palette.put("tones", tones);
        } catch (JSONException ignored) {}
        return palette;
    }

    private static String[] classicPalValues(String palKey, boolean isDark) {
        switch (palKey) {
            case "green":
                return new String[]{"#C9EFD3", "#17432A", "#E6F8EB", isDark ? "#7FD7A0" : "#2B7148"};
            case "rose":
                return new String[]{"#F6D0D0", "#702D32", "#FBE9E9", isDark ? "#EE9AA0" : "#A04650"};
            case "sky":
                return new String[]{"#CFE7FE", "#183F66", "#E8F3FF", isDark ? "#7DB9F2" : "#2E6CA8"};
            case "peach":
                return new String[]{"#FAE0B4", "#6F4410", "#FDF3E0", isDark ? "#EDB764" : "#955B12"};
            case "gold":
                return new String[]{"#F7E9AA", "#5D4911", "#FCF4D6", isDark ? "#E3CB5A" : "#7F6310"};
            case "lavender":
                return new String[]{"#E2D6FF", "#49346F", "#F0E9FF", isDark ? "#B9A2F2" : "#6B518F"};
            case "teal":
                return new String[]{"#CDEEEA", "#0F4A47", "#E6F7F5", isDark ? "#6FCFC6" : "#186F6A"};
            case "sand":
                return new String[]{"#DEC9A8", "#43341B", "#EFE3CE", isDark ? "#CDB688" : "#785E30"};
            case "indigo":
                return new String[]{"#D5DCFF", "#25306F", "#EAEFFF", isDark ? "#94A8F4" : "#3C4CB0"};
            case "magenta":
                return new String[]{"#FAD4EC", "#6D1D51", "#FDEAF6", isDark ? "#E28CC5" : "#9B2B74"};
            default:
                return new String[]{"#EFE9DD", "#24201C", "#FBF8F2", isDark ? "#EDEBE6" : "#24201C"};
        }
    }

    public static int parseColorSafe(String hexOrArgb, int fallback) {
        if (hexOrArgb == null) return fallback;
        String clean = hexOrArgb.trim();
        if (clean.startsWith("#")) {
            clean = clean.substring(1);
        }
        try {
            if (clean.length() == 6) {
                return (int) (0xFF000000L | Long.parseLong(clean, 16));
            }
            if (clean.length() == 8) {
                return (int) Long.parseLong(clean, 16);
            }
            if (clean.length() == 3) {
                char r = clean.charAt(0);
                char g = clean.charAt(1);
                char b = clean.charAt(2);
                String expanded = "" + r + r + g + g + b + b;
                return (int) (0xFF000000L | Long.parseLong(expanded, 16));
            }
        } catch (NumberFormatException ignored) {}
        return fallback;
    }

    public static ToneColors getToneColors(Context context, String toneKey) {
        return getToneColors(getThemePalette(context), toneKey);
    }

    public static ToneColors getToneColors(JSONObject palette, String toneKey) {
        JSONObject safePalette = palette != null ? palette : buildClassicFallbackPalette(false);
        int card = parseColorSafe(safePalette.optString("card"), 0xFFFBF8F2);
        int inset = parseColorSafe(safePalette.optString("inset"), 0xFFEFE9DD);
        int defaultBorder = parseColorSafe(safePalette.optString("border"), 0xFFE2D9C8);
        int textPrimary = parseColorSafe(safePalette.optString("textPrimary"), 0xFF24201C);

        JSONObject tones = safePalette.optJSONObject("tones");
        JSONObject tone = null;
        if (tones != null) {
            if (toneKey != null && !toneKey.trim().isEmpty()) {
                tone = tones.optJSONObject(toneKey.trim());
                if (tone == null) {
                    tone = tones.optJSONObject(toneKey.trim().toUpperCase(Locale.ROOT));
                }
            }
            if (tone == null) {
                tone = tones.optJSONObject("NEUTRAL");
            }
        }

        int bg = tone != null ? parseColorSafe(tone.optString("bg"), inset) : inset;
        int ink = tone != null ? parseColorSafe(tone.optString("ink"), textPrimary) : textPrimary;
        int soft = tone != null ? parseColorSafe(tone.optString("soft"), card) : card;
        int accent = tone != null ? parseColorSafe(tone.optString("accent"), ink) : textPrimary;
        int border = tone != null ? parseColorSafe(tone.optString("border"), defaultBorder) : defaultBorder;

        if (safePalette.optBoolean("isMinimal", false)) {
            return new ToneColors(card, accent, card, accent, border);
        }
        return new ToneColors(bg, ink, soft, accent, border);
    }

    public static String getSelectedGroupId(Context context) {
        if (context == null) return "";
        JSONObject snap = getSnapshot(context);
        JSONArray groups = snap.optJSONArray("groups");
        String stored = prefs(context).getString(KEY_SELECTED_GROUP_ID, "");
        return resolveValidGroupId(groups, stored, snap.optString("defaultGroupId", ""));
    }

    public static JSONObject getDisplayGroup(Context context) {
        if (context == null) return null;
        JSONObject snap = getSnapshot(context);
        JSONArray groups = snap.optJSONArray("groups");
        if (groups == null || groups.length() == 0) return null;
        String stored = prefs(context).getString(KEY_SELECTED_GROUP_ID, "");
        String targetId = resolveValidGroupId(groups, stored, snap.optString("defaultGroupId", ""));
        for (int i = 0; i < groups.length(); i++) {
            JSONObject g = groups.optJSONObject(i);
            if (g != null && targetId.equals(g.optString("groupId", ""))) {
                return g;
            }
        }
        return groups.optJSONObject(0);
    }

    public static String cycleGroup(Context context) {
        if (context == null) return "";
        synchronized (LOCK) {
            JSONObject snap = getSnapshot(context);
            JSONArray groups = snap.optJSONArray("groups");
            if (groups == null || groups.length() == 0) return "";

            List<String> activeIds = new ArrayList<>();
            List<String> allIds = new ArrayList<>();
            for (int i = 0; i < groups.length(); i++) {
                JSONObject g = groups.optJSONObject(i);
                if (g == null) continue;
                String id = g.optString("groupId", "");
                if (id.isEmpty()) continue;
                allIds.add(id);
                if (g.optBoolean("hasTrainingToday", false)) {
                    activeIds.add(id);
                }
            }
            List<String> pool = activeIds.isEmpty() ? allIds : activeIds;
            if (pool.isEmpty()) return "";

            SharedPreferences sp = prefs(context);
            String current = sp.getString(KEY_SELECTED_GROUP_ID, "");
            int idx = pool.indexOf(current);
            String nextId = pool.get((idx + 1) % pool.size());
            sp.edit().putString(KEY_SELECTED_GROUP_ID, nextId).apply();
            return nextId;
        }
    }

    public static JSONArray getActiveGroupQueue(Context context) {
        JSONObject group = getDisplayGroup(context);
        if (group == null) return new JSONArray();
        String groupId = group.optString("groupId", "");
        if (groupId.isEmpty()) return new JSONArray();
        JSONObject queues = getSnapshot(context).optJSONObject("groupQueues");
        if (queues == null) return new JSONArray();
        JSONArray queue = queues.optJSONArray(groupId);
        return queue != null ? queue : new JSONArray();
    }

    public static int getGroupQueueIndex(Context context, String groupId) {
        if (context == null || groupId == null || groupId.isEmpty()) return 0;
        JSONObject map = parseObjectOrNull(prefs(context).getString(KEY_QUEUE_INDEX_MAP, null));
        if (map == null) return 0;
        return Math.max(0, map.optInt(groupId, 0));
    }

    public static void setGroupQueueIndex(Context context, String groupId, int idx) {
        if (context == null || groupId == null || groupId.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences sp = prefs(context);
            JSONObject map = parseObjectOrNull(sp.getString(KEY_QUEUE_INDEX_MAP, null));
            if (map == null) map = new JSONObject();
            try {
                map.put(groupId, Math.max(0, idx));
            } catch (JSONException ignored) {
                return;
            }
            sp.edit().putString(KEY_QUEUE_INDEX_MAP, map.toString()).apply();
        }
    }

    public static File resolveAudioFile(Context context, String relativePath) {
        if (context == null || relativePath == null) return null;
        String trimmed = relativePath.trim();
        if (trimmed.isEmpty() || trimmed.indexOf('\0') >= 0 || trimmed.indexOf('\\') >= 0) {
            return null;
        }
        String rel = trimmed.startsWith("audio/") ? trimmed.substring("audio/".length()) : trimmed;
        if (rel.isEmpty()) return null;
        try {
            File base = new File(context.getFilesDir(), "audio").getCanonicalFile();
            File target = new File(base, rel).getCanonicalFile();
            if (!target.getCanonicalPath().startsWith(base.getCanonicalPath() + File.separator) || !target.isFile()) {
                return null;
            }
            return target;
        } catch (IOException e) {
            return null;
        }
    }

    public static JSONObject createDefaultTimerState(long nowMs) {
        JSONObject t = new JSONObject();
        try {
            t.put("mode", "STOPWATCH");
            t.put("running", false);
            t.put("swAccumMs", 0L);
            t.put("swStartedAt", JSONObject.NULL);
            t.put("cdDurationMs", 60_000L);
            t.put("cdRemainingMs", 60_000L);
            t.put("cdEndAt", JSONObject.NULL);
            t.put("tabataWorkSec", 20);
            t.put("tabataRestSec", 10);
            t.put("tabataRounds", 8);
            t.put("tabataPhase", "IDLE");
            t.put("tabataRound", 1);
            t.put("tabataRemainingMs", 10_000L);
            t.put("tabataEndAt", JSONObject.NULL);
            t.put("muted", false);

            JSONArray presets = new JSONArray();
            presets.put(60);
            presets.put(90);
            presets.put(120);
            presets.put(180);
            t.put("presetsSec", presets);

            JSONArray tabataPresets = new JSONArray();
            tabataPresets.put(tabataPresetObj(20, 10, 8));
            tabataPresets.put(tabataPresetObj(40, 20, 6));
            tabataPresets.put(tabataPresetObj(30, 15, 8));
            t.put("tabataPresets", tabataPresets);

            t.put("updatedAt", nowMs);
        } catch (JSONException ignored) {}
        return t;
    }

    private static JSONObject tabataPresetObj(int workSec, int restSec, int rounds) throws JSONException {
        JSONObject obj = new JSONObject();
        obj.put("workSec", workSec);
        obj.put("restSec", restSec);
        obj.put("rounds", rounds);
        return obj;
    }

    public static JSONObject getTimerState(Context context) {
        if (context != null) {
            JSONObject stored = parseObjectOrNull(prefs(context).getString(KEY_TIMER_JSON, null));
            if (stored != null) return stored;
            JSONObject snapTimer = getSnapshot(context).optJSONObject("timer");
            if (snapTimer != null) {
                JSONObject copy = parseObjectOrNull(snapTimer.toString());
                if (copy != null) return copy;
            }
        }
        return createDefaultTimerState(System.currentTimeMillis());
    }

    public static void saveTimerState(Context context, JSONObject timer, boolean markDirty) {
        if (context == null || timer == null) return;
        synchronized (LOCK) {
            prefs(context).edit()
                .putString(KEY_TIMER_JSON, timer.toString())
                .putBoolean(KEY_TIMER_DIRTY, markDirty)
                .apply();
        }
    }

    public static boolean isTimerDirty(Context context) {
        if (context == null) return false;
        return prefs(context).getBoolean(KEY_TIMER_DIRTY, false);
    }

    public static JSONObject takeDirtyTimerState(Context context) {
        if (context == null) return null;
        synchronized (LOCK) {
            SharedPreferences sp = prefs(context);
            if (!sp.getBoolean(KEY_TIMER_DIRTY, false)) {
                return null;
            }
            JSONObject timer = parseObjectOrNull(sp.getString(KEY_TIMER_JSON, null));
            sp.edit().putBoolean(KEY_TIMER_DIRTY, false).apply();
            return timer;
        }
    }

    public static void setMusicState(
        Context context,
        boolean playing,
        String title,
        String targetLabel,
        String groupId,
        String assignmentId,
        double positionSec,
        double durationSec
    ) {
        if (context == null) return;
        JSONObject state = new JSONObject();
        try {
            state.put("playing", playing);
            state.put("title", title != null ? title : "");
            state.put("targetLabel", targetLabel != null ? targetLabel : "");
            state.put("groupId", groupId != null ? groupId : "");
            state.put("assignmentId", assignmentId != null ? assignmentId : "");
            state.put("positionSec", Math.max(0.0, positionSec));
            state.put("durationSec", Math.max(0.0, durationSec));
            state.put("updatedAt", System.currentTimeMillis());
        } catch (JSONException ignored) {
            return;
        }
        synchronized (LOCK) {
            prefs(context).edit().putString(KEY_MUSIC_STATE_JSON, state.toString()).apply();
        }
    }

    public static JSONObject getMusicState(Context context) {
        if (context != null) {
            JSONObject stored = parseObjectOrNull(prefs(context).getString(KEY_MUSIC_STATE_JSON, null));
            if (stored != null) return stored;
            JSONObject snap = getSnapshot(context);
            JSONObject fallback = new JSONObject();
            try {
                fallback.put("playing", snap.optBoolean("musicPlaying", false));
                fallback.put("title", snap.optString("musicTitle", ""));
                fallback.put("targetLabel", snap.optString("musicTargetLabel", ""));
                fallback.put("groupId", getSelectedGroupId(context));
                fallback.put("assignmentId", "");
                fallback.put("positionSec", 0.0);
                fallback.put("durationSec", 0.0);
            } catch (JSONException ignored) {}
            return fallback;
        }
        return new JSONObject();
    }

    public static boolean isMusicPlaying(Context context) {
        return getMusicState(context).optBoolean("playing", false);
    }

    private static String resolveValidGroupId(JSONArray groups, String currentId, String defaultGroupId) {
        if (groups == null || groups.length() == 0) return "";
        if (currentId != null && !currentId.isEmpty() && containsGroup(groups, currentId)) {
            return currentId;
        }
        if (defaultGroupId != null && !defaultGroupId.isEmpty() && containsGroup(groups, defaultGroupId)) {
            return defaultGroupId;
        }
        String firstOverall = "";
        for (int i = 0; i < groups.length(); i++) {
            JSONObject g = groups.optJSONObject(i);
            if (g == null) continue;
            String id = g.optString("groupId", "");
            if (id.isEmpty()) continue;
            if (firstOverall.isEmpty()) firstOverall = id;
            if (g.optBoolean("hasTrainingToday", false)) {
                return id;
            }
        }
        return firstOverall;
    }

    private static boolean containsGroup(JSONArray groups, String groupId) {
        for (int i = 0; i < groups.length(); i++) {
            JSONObject g = groups.optJSONObject(i);
            if (g != null && groupId.equals(g.optString("groupId", ""))) {
                return true;
            }
        }
        return false;
    }

    private static JSONObject parseObjectOrNull(String raw) {
        if (raw == null || raw.isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }
}
