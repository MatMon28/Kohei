package app.kohei.diary;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Local Capacitor plugin for Focus Mode distraction blocking:
 * - Screen Pinning (`startLockTask` / `stopLockTask`)
 * - Do Not Disturb (`INTERRUPTION_FILTER_PRIORITY`, preserving media audio for Web Audio cues,
 *   and restoring the user's previous filter on exit).
 */
@CapacitorPlugin(name = "FocusMode")
public class FocusModePlugin extends Plugin {
    private static final String PREFS_NAME = "kohei_focus_native";
    private static final String KEY_DND_APPLIED = "dndAppliedByKohei";
    private static final String KEY_PREV_FILTER = "previousFilter";

    @PluginMethod
    public void startPinning(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("pinned", false);
            call.resolve(res);
            return;
        }
        activity.runOnUiThread(() -> {
            boolean pinned = false;
            try {
                ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null) {
                    if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) {
                        activity.startLockTask();
                    }
                    pinned = true;
                }
            } catch (SecurityException | IllegalStateException ignored) {
                pinned = false;
            }
            JSObject res = new JSObject();
            res.put("pinned", pinned);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void stopPinning(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("pinned", false);
            call.resolve(res);
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE) {
                    activity.stopLockTask();
                }
            } catch (SecurityException | IllegalStateException ignored) {
                // Already unpinned or not allowed in current state
            }
            JSObject res = new JSObject();
            res.put("pinned", false);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void isPinned(PluginCall call) {
        Activity activity = getActivity();
        boolean pinned = false;
        if (activity != null) {
            ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
            pinned = am != null && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
        }
        JSObject res = new JSObject();
        res.put("pinned", pinned);
        call.resolve(res);
    }

    @PluginMethod
    public void hasDndAccess(PluginCall call) {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean granted = nm != null && nm.isNotificationPolicyAccessGranted();
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void requestDndAccess(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            try {
                Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                activity.startActivity(intent);
            } catch (Exception ignored) {
                // Settings screen unavailable on this device
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void enableDnd(PluginCall call) {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.isNotificationPolicyAccessGranted()) {
            JSObject res = new JSObject();
            res.put("enabled", false);
            res.put("needsPermission", true);
            call.resolve(res);
            return;
        }

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean alreadyApplied = prefs.getBoolean(KEY_DND_APPLIED, false);
        SharedPreferences.Editor editor = prefs.edit();
        if (!alreadyApplied) {
            editor.putInt(KEY_PREV_FILTER, nm.getCurrentInterruptionFilter());
        }
        // Use PRIORITY (never NONE / Total Silence) so media audio & Web Audio timer chimes stay audible.
        nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
        editor.putBoolean(KEY_DND_APPLIED, true);
        editor.apply();

        JSObject res = new JSObject();
        res.put("enabled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void disableDnd(PluginCall call) {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean appliedByKohei = prefs.getBoolean(KEY_DND_APPLIED, false);

        if (nm == null || !nm.isNotificationPolicyAccessGranted() || !appliedByKohei) {
            JSObject res = new JSObject();
            res.put("restored", false);
            call.resolve(res);
            return;
        }

        int previousFilter = prefs.getInt(KEY_PREV_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL);
        nm.setInterruptionFilter(previousFilter);
        prefs.edit().putBoolean(KEY_DND_APPLIED, false).apply();

        JSObject res = new JSObject();
        res.put("restored", true);
        call.resolve(res);
    }
}
