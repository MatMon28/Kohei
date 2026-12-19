package app.kohei.diary;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class CoachWidgetTimerController extends BroadcastReceiver {
    public static final String ACTION_CYCLE_MODE = "app.kohei.diary.widget.TIMER_CYCLE_MODE";
    public static final String ACTION_CYCLE_PRESET = "app.kohei.diary.widget.TIMER_CYCLE_PRESET";
    public static final String ACTION_TOGGLE = "app.kohei.diary.widget.TIMER_TOGGLE";
    public static final String ACTION_RESET = "app.kohei.diary.widget.TIMER_RESET";
    public static final String ACTION_SKIP_PHASE = "app.kohei.diary.widget.TIMER_SKIP_PHASE";
    public static final String ACTION_ALARM_FIRED = "app.kohei.diary.widget.TIMER_ALARM_FIRED";
    public static final String ACTION_REFRESH = "app.kohei.diary.widget.REFRESH";

    public static final String NOTIFICATION_CHANNEL_ID = "kohei_widget_timer";
    public static final int NOTIFICATION_ID = 4401;
    private static final int ALARM_REQUEST_CODE = 4402;
    private static final long ALARM_EARLY_TOLERANCE_MS = 500L;
    private static final long[] VIBRATION_PATTERN = new long[]{0, 220, 120, 220};

    private static final int[] DEFAULT_PRESETS_SEC = new int[]{60, 90, 120, 180};
    private static final int[][] DEFAULT_TABATA_PRESETS = new int[][]{
        {20, 10, 8},
        {40, 20, 6},
        {30, 15, 8}
    };

    public static String nextMode(String current) {
        if ("STOPWATCH".equals(current)) return "COUNTDOWN";
        if ("COUNTDOWN".equals(current)) return "TABATA";
        return "STOPWATCH";
    }

    public static long computeStopwatchElapsedMs(JSONObject timer, long nowMs) {
        if (timer == null) return 0L;
        long accum = Math.max(0L, timer.optLong("swAccumMs", 0L));
        if ("STOPWATCH".equals(timer.optString("mode"))
            && timer.optBoolean("running", false)
            && !timer.isNull("swStartedAt")) {
            long startedAt = timer.optLong("swStartedAt", nowMs);
            return accum + Math.max(0L, nowMs - startedAt);
        }
        return accum;
    }

    public static long computeCountdownRemainingMs(JSONObject timer, long nowMs) {
        if (timer == null) return 60_000L;
        if ("COUNTDOWN".equals(timer.optString("mode"))
            && timer.optBoolean("running", false)
            && !timer.isNull("cdEndAt")) {
            long endAt = timer.optLong("cdEndAt", nowMs);
            return Math.max(0L, endAt - nowMs);
        }
        long fallback = Math.max(0L, timer.optLong("cdDurationMs", 60_000L));
        return Math.max(0L, timer.optLong("cdRemainingMs", fallback));
    }

    public static long computeTabataRemainingMs(JSONObject timer, long nowMs) {
        if (timer == null) return 10_000L;
        if ("TABATA".equals(timer.optString("mode"))
            && timer.optBoolean("running", false)
            && !timer.isNull("tabataEndAt")) {
            long endAt = timer.optLong("tabataEndAt", nowMs);
            return Math.max(0L, endAt - nowMs);
        }
        long workMs = Math.max(1, timer.optInt("tabataWorkSec", 20)) * 1000L;
        return Math.max(0L, timer.optLong("tabataRemainingMs", workMs));
    }

    public static JSONObject advanceTabata(JSONObject timer, long nowMs) {
        JSONObject next;
        try {
            next = timer != null ? new JSONObject(timer.toString()) : CoachWidgetStore.createDefaultTimerState(nowMs);
        } catch (JSONException e) {
            next = CoachWidgetStore.createDefaultTimerState(nowMs);
        }

        String phase = next.optString("tabataPhase", "IDLE");
        int round = Math.max(1, next.optInt("tabataRound", 1));
        int rounds = Math.max(1, next.optInt("tabataRounds", 8));
        long workMs = Math.max(1, next.optInt("tabataWorkSec", 20)) * 1000L;
        long restMs = Math.max(1, next.optInt("tabataRestSec", 10)) * 1000L;
        boolean wasRunning = next.optBoolean("running", false);

        try {
            if ("IDLE".equals(phase) || "PREP".equals(phase)) {
                next.put("tabataPhase", "WORK");
                next.put("tabataRound", 1);
                next.put("tabataRemainingMs", workMs);
                next.put("tabataEndAt", wasRunning ? nowMs + workMs : JSONObject.NULL);
            } else if ("WORK".equals(phase)) {
                if (round >= rounds) {
                    next.put("tabataPhase", "DONE");
                    next.put("running", false);
                    next.put("tabataRemainingMs", 0L);
                    next.put("tabataEndAt", JSONObject.NULL);
                } else {
                    next.put("tabataPhase", "REST");
                    next.put("tabataRemainingMs", restMs);
                    next.put("tabataEndAt", wasRunning ? nowMs + restMs : JSONObject.NULL);
                }
            } else if ("REST".equals(phase)) {
                if (round >= rounds) {
                    next.put("tabataPhase", "DONE");
                    next.put("running", false);
                    next.put("tabataRemainingMs", 0L);
                    next.put("tabataEndAt", JSONObject.NULL);
                } else {
                    next.put("tabataPhase", "WORK");
                    next.put("tabataRound", round + 1);
                    next.put("tabataRemainingMs", workMs);
                    next.put("tabataEndAt", wasRunning ? nowMs + workMs : JSONObject.NULL);
                }
            } else {
                next.put("tabataPhase", "IDLE");
                next.put("running", false);
                next.put("tabataRound", 1);
                next.put("tabataRemainingMs", workMs);
                next.put("tabataEndAt", JSONObject.NULL);
            }
            next.put("updatedAt", nowMs);
        } catch (JSONException ignored) {}

        return next;
    }

    public static void notifyWidgetsUpdated(Context context) {
        if (context == null) return;
        Intent refresh = new Intent(ACTION_REFRESH);
        refresh.setPackage(context.getPackageName());
        context.sendBroadcast(refresh);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        long now = System.currentTimeMillis();
        JSONObject timer = CoachWidgetStore.getTimerState(context);

        switch (action) {
            case ACTION_CYCLE_MODE:
                handleCycleMode(context, timer, now);
                break;
            case ACTION_CYCLE_PRESET:
                handleCyclePreset(context, timer, now);
                break;
            case ACTION_TOGGLE:
                handleToggle(context, timer, now);
                break;
            case ACTION_RESET:
                handleReset(context, timer, now);
                break;
            case ACTION_SKIP_PHASE:
                handleSkipPhase(context, timer, now);
                break;
            case ACTION_ALARM_FIRED:
                handleAlarmFired(context, timer, now);
                break;
            default:
                break;
        }
    }

    private void handleCycleMode(Context context, JSONObject timer, long now) {
        String currentMode = timer.optString("mode", "STOPWATCH");
        boolean running = timer.optBoolean("running", false);
        try {
            if (running) {
                if ("STOPWATCH".equals(currentMode)) {
                    timer.put("swAccumMs", computeStopwatchElapsedMs(timer, now));
                    timer.put("swStartedAt", JSONObject.NULL);
                } else if ("COUNTDOWN".equals(currentMode)) {
                    timer.put("cdRemainingMs", computeCountdownRemainingMs(timer, now));
                    timer.put("cdEndAt", JSONObject.NULL);
                } else if ("TABATA".equals(currentMode)) {
                    timer.put("tabataRemainingMs", computeTabataRemainingMs(timer, now));
                    timer.put("tabataEndAt", JSONObject.NULL);
                }
                timer.put("running", false);
                cancelAlarm(context);
            }
            timer.put("mode", nextMode(currentMode));
            timer.put("updatedAt", now);
        } catch (JSONException ignored) {}
        CoachWidgetStore.saveTimerState(context, timer, true);
        notifyWidgetsUpdated(context);
    }

    private void handleCyclePreset(Context context, JSONObject timer, long now) {
        String mode = timer.optString("mode", "STOPWATCH");
        if ("STOPWATCH".equals(mode)) {
            handleToggle(context, timer, now);
            return;
        }
        if (timer.optBoolean("running", false)) {
            return;
        }
        try {
            if ("COUNTDOWN".equals(mode)) {
                int[] presets = readCountdownPresets(timer);
                int currentSec = (int) Math.round(timer.optLong("cdDurationMs", 60_000L) / 1000.0);
                int idx = -1;
                for (int i = 0; i < presets.length; i++) {
                    if (presets[i] == currentSec) {
                        idx = i;
                        break;
                    }
                }
                int nextSec = presets[(idx + 1) % presets.length];
                long nextMs = nextSec * 1000L;
                timer.put("cdDurationMs", nextMs);
                timer.put("cdRemainingMs", nextMs);
                timer.put("cdEndAt", JSONObject.NULL);
                timer.put("updatedAt", now);
                CoachWidgetStore.saveTimerState(context, timer, true);
                notifyWidgetsUpdated(context);
            } else if ("TABATA".equals(mode)) {
                String phase = timer.optString("tabataPhase", "IDLE");
                if (!"IDLE".equals(phase) && !"DONE".equals(phase)) {
                    return;
                }
                int[][] presets = readTabataPresets(timer);
                int curWork = timer.optInt("tabataWorkSec", 20);
                int curRest = timer.optInt("tabataRestSec", 10);
                int curRounds = timer.optInt("tabataRounds", 8);
                int idx = -1;
                for (int i = 0; i < presets.length; i++) {
                    if (presets[i][0] == curWork && presets[i][1] == curRest && presets[i][2] == curRounds) {
                        idx = i;
                        break;
                    }
                }
                int[] nextPreset = presets[(idx + 1) % presets.length];
                timer.put("tabataWorkSec", nextPreset[0]);
                timer.put("tabataRestSec", nextPreset[1]);
                timer.put("tabataRounds", nextPreset[2]);
                timer.put("tabataPhase", "IDLE");
                timer.put("tabataRound", 1);
                timer.put("tabataRemainingMs", nextPreset[0] * 1000L);
                timer.put("tabataEndAt", JSONObject.NULL);
                timer.put("updatedAt", now);
                CoachWidgetStore.saveTimerState(context, timer, true);
                notifyWidgetsUpdated(context);
            }
        } catch (JSONException ignored) {}
    }

    private void handleToggle(Context context, JSONObject timer, long now) {
        String mode = timer.optString("mode", "STOPWATCH");
        boolean running = timer.optBoolean("running", false);
        try {
            if ("STOPWATCH".equals(mode)) {
                if (running) {
                    timer.put("swAccumMs", computeStopwatchElapsedMs(timer, now));
                    timer.put("swStartedAt", JSONObject.NULL);
                    timer.put("running", false);
                } else {
                    timer.put("swStartedAt", now);
                    timer.put("running", true);
                }
                cancelAlarm(context);
            } else if ("COUNTDOWN".equals(mode)) {
                if (running) {
                    timer.put("cdRemainingMs", computeCountdownRemainingMs(timer, now));
                    timer.put("cdEndAt", JSONObject.NULL);
                    timer.put("running", false);
                    cancelAlarm(context);
                } else {
                    long rem = Math.max(0L, timer.optLong("cdRemainingMs", timer.optLong("cdDurationMs", 60_000L)));
                    if (rem <= 0L) {
                        rem = Math.max(1000L, timer.optLong("cdDurationMs", 60_000L));
                    }
                    long endAt = now + rem;
                    timer.put("cdRemainingMs", rem);
                    timer.put("cdEndAt", endAt);
                    timer.put("running", true);
                    scheduleAlarm(context, endAt);
                }
            } else if ("TABATA".equals(mode)) {
                if (running) {
                    timer.put("tabataRemainingMs", computeTabataRemainingMs(timer, now));
                    timer.put("tabataEndAt", JSONObject.NULL);
                    timer.put("running", false);
                    cancelAlarm(context);
                } else {
                    String phase = timer.optString("tabataPhase", "IDLE");
                    long rem;
                    if ("IDLE".equals(phase) || "DONE".equals(phase)) {
                        rem = Math.max(1, timer.optInt("tabataWorkSec", 20)) * 1000L;
                        timer.put("tabataPhase", "WORK");
                        timer.put("tabataRound", 1);
                    } else {
                        rem = Math.max(0L, timer.optLong("tabataRemainingMs", Math.max(1, timer.optInt("tabataWorkSec", 20)) * 1000L));
                        if (rem <= 0L) rem = 1000L;
                    }
                    long endAt = now + rem;
                    timer.put("tabataRemainingMs", rem);
                    timer.put("tabataEndAt", endAt);
                    timer.put("running", true);
                    scheduleAlarm(context, endAt);
                }
            }
            timer.put("updatedAt", now);
        } catch (JSONException ignored) {}
        CoachWidgetStore.saveTimerState(context, timer, true);
        notifyWidgetsUpdated(context);
    }

    private void handleReset(Context context, JSONObject timer, long now) {
        cancelAlarm(context);
        String mode = timer.optString("mode", "STOPWATCH");
        try {
            timer.put("running", false);
            if ("STOPWATCH".equals(mode)) {
                timer.put("swAccumMs", 0L);
                timer.put("swStartedAt", JSONObject.NULL);
            } else if ("COUNTDOWN".equals(mode)) {
                long dur = Math.max(1000L, timer.optLong("cdDurationMs", 60_000L));
                timer.put("cdRemainingMs", dur);
                timer.put("cdEndAt", JSONObject.NULL);
            } else if ("TABATA".equals(mode)) {
                long workMs = Math.max(1, timer.optInt("tabataWorkSec", 20)) * 1000L;
                timer.put("tabataPhase", "IDLE");
                timer.put("tabataRound", 1);
                timer.put("tabataRemainingMs", workMs);
                timer.put("tabataEndAt", JSONObject.NULL);
            }
            timer.put("updatedAt", now);
        } catch (JSONException ignored) {}
        CoachWidgetStore.saveTimerState(context, timer, true);
        notifyWidgetsUpdated(context);
    }

    private void handleSkipPhase(Context context, JSONObject timer, long now) {
        if (!"TABATA".equals(timer.optString("mode"))) {
            return;
        }
        JSONObject next = advanceTabata(timer, now);
        if (next.optBoolean("running", false) && !next.isNull("tabataEndAt")) {
            scheduleAlarm(context, next.optLong("tabataEndAt"));
        } else {
            cancelAlarm(context);
        }
        CoachWidgetStore.saveTimerState(context, next, true);
        notifyWidgetsUpdated(context);
    }

    private void handleAlarmFired(Context context, JSONObject timer, long now) {
        if (!timer.optBoolean("running", false)) {
            return;
        }
        String mode = timer.optString("mode", "STOPWATCH");
        boolean muted = timer.optBoolean("muted", false);

        if ("COUNTDOWN".equals(mode)) {
            if (!timer.isNull("cdEndAt")) {
                long endAt = timer.optLong("cdEndAt", now);
                if (endAt - now > ALARM_EARLY_TOLERANCE_MS) {
                    scheduleAlarm(context, endAt);
                    return;
                }
            }
            try {
                timer.put("running", false);
                timer.put("cdRemainingMs", 0L);
                timer.put("cdEndAt", JSONObject.NULL);
                timer.put("updatedAt", now);
            } catch (JSONException ignored) {}
            CoachWidgetStore.saveTimerState(context, timer, true);
            if (!CoachWidgetStore.isMusicPlaying(context) && !muted) {
                postTimerNotification(context, "Kohei Timer", "Countdown finished");
            }
            notifyWidgetsUpdated(context);
        } else if ("TABATA".equals(mode)) {
            if (!timer.isNull("tabataEndAt")) {
                long endAt = timer.optLong("tabataEndAt", now);
                if (endAt - now > ALARM_EARLY_TOLERANCE_MS) {
                    scheduleAlarm(context, endAt);
                    return;
                }
            }
            JSONObject next = advanceTabata(timer, now);
            String nextPhase = next.optString("tabataPhase", "DONE");
            CoachWidgetStore.saveTimerState(context, next, true);

            if ("DONE".equals(nextPhase)) {
                cancelAlarm(context);
                if (!CoachWidgetStore.isMusicPlaying(context) && !muted) {
                    postTimerNotification(context, "Kohei Tabata", "Workout complete");
                }
            } else {
                if (next.optBoolean("running", false) && !next.isNull("tabataEndAt")) {
                    scheduleAlarm(context, next.optLong("tabataEndAt"));
                }
                if (!CoachWidgetStore.isMusicPlaying(context) && !muted) {
                    int round = next.optInt("tabataRound", 1);
                    int rounds = next.optInt("tabataRounds", 8);
                    String body = "WORK".equals(nextPhase)
                        ? "Work — Round " + round + "/" + rounds
                        : "Rest — Round " + round + "/" + rounds;
                    postTimerNotification(context, "Kohei Tabata", body);
                }
            }
            notifyWidgetsUpdated(context);
        }
    }

    private static PendingIntent buildAlarmPendingIntent(Context context) {
        Intent intent = new Intent(context, CoachWidgetTimerController.class);
        intent.setAction(ACTION_ALARM_FIRED);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, flags);
    }

    private static void scheduleAlarm(Context context, long triggerAtMs) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildAlarmPendingIntent(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (am.canScheduleExactAlarms()) {
                try {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    return;
                } catch (SecurityException ignored) {
                    // Fall back to inexact alarm
                }
            }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        } else {
            am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        }
    }

    private static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(buildAlarmPendingIntent(context));
    }

    private static void postTimerNotification(Context context, String title, String body) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel existing = nm.getNotificationChannel(NOTIFICATION_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    NOTIFICATION_CHANNEL_ID,
                    "Kohei Timer Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Countdown and Tabata alerts from home-screen widgets");
                channel.enableVibration(true);
                channel.setVibrationPattern(VIBRATION_PATTERN);
                if (soundUri != null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    channel.setSound(soundUri, attrs);
                }
                nm.createNotificationChannel(channel);
            }
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setVibrate(VIBRATION_PATTERN);

        if (soundUri != null) {
            builder.setSound(soundUri);
        }

        Intent launch = context.getPackageManager() != null
            ? context.getPackageManager().getLaunchIntentForPackage(context.getPackageName())
            : null;
        if (launch != null) {
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            builder.setContentIntent(PendingIntent.getActivity(context, NOTIFICATION_ID, launch, piFlags));
        }

        nm.notify(NOTIFICATION_ID, builder.build());
    }

    private static int[] readCountdownPresets(JSONObject timer) {
        JSONArray arr = timer.optJSONArray("presetsSec");
        if (arr == null || arr.length() == 0) return DEFAULT_PRESETS_SEC;
        int[] out = new int[arr.length()];
        int count = 0;
        for (int i = 0; i < arr.length(); i++) {
            int val = arr.optInt(i, 0);
            if (val > 0) out[count++] = val;
        }
        if (count == 0) return DEFAULT_PRESETS_SEC;
        if (count == out.length) return out;
        int[] trimmed = new int[count];
        System.arraycopy(out, 0, trimmed, 0, count);
        return trimmed;
    }

    private static int[][] readTabataPresets(JSONObject timer) {
        JSONArray arr = timer.optJSONArray("tabataPresets");
        if (arr == null || arr.length() == 0) return DEFAULT_TABATA_PRESETS;
        int[][] out = new int[arr.length()][3];
        int count = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj == null) continue;
            int w = obj.optInt("workSec", 0);
            int r = obj.optInt("restSec", 0);
            int rounds = obj.optInt("rounds", 0);
            if (w > 0 && r > 0 && rounds > 0) {
                out[count][0] = w;
                out[count][1] = r;
                out[count][2] = rounds;
                count++;
            }
        }
        if (count == 0) return DEFAULT_TABATA_PRESETS;
        if (count == out.length) return out;
        int[][] trimmed = new int[count][3];
        System.arraycopy(out, 0, trimmed, 0, count);
        return trimmed;
    }
}
