package app.kohei.diary;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.File;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

public class CoachWidgetActionReceiver extends BroadcastReceiver {
    public static final String ACTION_REFRESH = "app.kohei.diary.widget.REFRESH";
    public static final String ACTION_CYCLE_GROUP = "app.kohei.diary.widget.CYCLE_GROUP";
    public static final String ACTION_MUSIC_PLAY_PAUSE = "app.kohei.diary.widget.MUSIC_PLAY_PAUSE";
    public static final String ACTION_MUSIC_NEXT = "app.kohei.diary.widget.MUSIC_NEXT";
    public static final String ACTION_MUSIC_PREV = "app.kohei.diary.widget.MUSIC_PREV";
    public static final String ACTION_MUSIC_CLOSE = "app.kohei.diary.widget.MUSIC_CLOSE";
    public static final String ACTION_BOUNDARY_TICK = "app.kohei.diary.widget.BOUNDARY_TICK";

    private static final int REQ_BOUNDARY_ALARM = 5030;
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        switch (action) {
            case ACTION_REFRESH:
                CoachWidgetRenderer.renderAll(context);
                scheduleNextBoundary(context);
                break;
            case ACTION_CYCLE_GROUP:
                CoachWidgetStore.cycleGroup(context);
                CoachWidgetRenderer.renderAll(context);
                scheduleNextBoundary(context);
                break;
            case ACTION_MUSIC_PLAY_PAUSE:
                handleMusicPlayPause(context);
                break;
            case ACTION_MUSIC_NEXT:
                handleMusicStep(context, 1);
                break;
            case ACTION_MUSIC_PREV:
                handleMusicStep(context, -1);
                break;
            case ACTION_MUSIC_CLOSE:
                handleMusicClose(context);
                break;
            case ACTION_BOUNDARY_TICK:
                CoachWidgetRenderer.renderAll(context);
                scheduleNextBoundary(context);
                break;
            default:
                break;
        }
    }

    private static void handleMusicPlayPause(Context context) {
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        String groupId = group != null ? group.optString("groupId", "") : "";
        JSONArray queue = CoachWidgetStore.getActiveGroupQueue(context);
        JSONObject musicState = CoachWidgetStore.getMusicState(context);

        if (queue.length() == 0) {
            if (musicState.optBoolean("playing", false)) {
                MusicPlaybackService.toggleWidgetPause(context);
            }
            CoachWidgetRenderer.renderAll(context);
            return;
        }

        int len = queue.length();
        int idx = ((CoachWidgetStore.getGroupQueueIndex(context, groupId) % len) + len) % len;
        JSONObject track = queue.optJSONObject(idx);
        if (track == null) {
            CoachWidgetRenderer.renderAll(context);
            return;
        }

        String assignmentId = track.optString("assignmentId", "");
        String loadedGroupId = musicState.optString("groupId", "");
        String loadedAssignmentId = musicState.optString("assignmentId", "");
        ExoPlayer player = MusicPlaybackService.getSharedPlayer();
        boolean alreadyLoaded = player != null
            && player.getMediaItemCount() > 0
            && groupId.equals(loadedGroupId)
            && assignmentId.equals(loadedAssignmentId);

        if (alreadyLoaded) {
            MusicPlaybackService.toggleWidgetPause(context);
            CoachWidgetRenderer.renderAll(context);
            return;
        }

        String relPath = track.optString("relativePath", "");
        File audioFile = CoachWidgetStore.resolveAudioFile(context, relPath);
        if (audioFile != null) {
            String title = track.optString("title", "");
            String targetLabel = track.optString("targetLabel", "");
            double trimStartSec = Math.max(0.0, track.optDouble("trimStartSec", 0.0));
            double trimEndSec = Math.max(0.0, track.optDouble("trimEndSec", 0.0));
            double durationSec = Math.max(0.0, track.optDouble("durationSec", 0.0));

            CoachWidgetStore.setMusicState(
                context,
                true,
                title,
                targetLabel,
                groupId,
                assignmentId,
                trimStartSec,
                durationSec
            );
            MusicPlaybackService.playWidgetTrack(
                context,
                audioFile,
                title,
                targetLabel,
                trimStartSec,
                trimEndSec
            );
        } else if (musicState.optBoolean("playing", false)) {
            MusicPlaybackService.toggleWidgetPause(context);
        }
        CoachWidgetRenderer.renderAll(context);
    }

    private static void handleMusicStep(Context context, int delta) {
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        String groupId = group != null ? group.optString("groupId", "") : "";
        JSONArray queue = CoachWidgetStore.getActiveGroupQueue(context);
        if (queue.length() == 0) {
            CoachWidgetRenderer.renderAll(context);
            return;
        }

        int len = queue.length();
        int currentIdx = CoachWidgetStore.getGroupQueueIndex(context, groupId);
        int nextIdx = ((currentIdx + delta) % len + len) % len;
        CoachWidgetStore.setGroupQueueIndex(context, groupId, nextIdx);

        JSONObject nextTrack = queue.optJSONObject(nextIdx);
        String nextTitle = nextTrack != null ? nextTrack.optString("title", "") : "";
        String nextTarget = nextTrack != null ? nextTrack.optString("targetLabel", "") : "";
        String nextAssignmentId = nextTrack != null ? nextTrack.optString("assignmentId", "") : "";
        double nextTrimStart = nextTrack != null ? Math.max(0.0, nextTrack.optDouble("trimStartSec", 0.0)) : 0.0;
        double nextDuration = nextTrack != null ? Math.max(0.0, nextTrack.optDouble("durationSec", 0.0)) : 0.0;

        // Cue paused on the newly selected track (matching Kohei's in-app rule)
        CoachWidgetStore.setMusicState(
            context,
            false,
            nextTitle,
            nextTarget,
            groupId,
            nextAssignmentId,
            nextTrimStart,
            nextDuration
        );

        final Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        ExoPlayer player = MusicPlaybackService.getSharedPlayer();
        if (player != null) {
            MAIN_HANDLER.post(() -> {
                ExoPlayer active = MusicPlaybackService.getSharedPlayer();
                if (active != null && active.getMediaItemCount() > 0) {
                    active.pause();
                    active.clearMediaItems();
                }
                CoachWidgetStore.setMusicState(
                    appCtx,
                    false,
                    nextTitle,
                    nextTarget,
                    groupId,
                    nextAssignmentId,
                    nextTrimStart,
                    nextDuration
                );
                CoachWidgetRenderer.renderAll(appCtx);
            });
        }

        CoachWidgetRenderer.renderAll(context);
    }

    private static void handleMusicClose(Context context) {
        JSONObject existing = CoachWidgetStore.getMusicState(context);
        final String title = existing.optString("title", "");
        final String targetLabel = existing.optString("targetLabel", "");
        final String groupId = existing.optString("groupId", "");
        final String assignmentId = existing.optString("assignmentId", "");
        final double durationSec = existing.optDouble("durationSec", 0.0);

        MusicPlaybackService.stopWidgetPlayback(context);
        CoachWidgetStore.setMusicState(
            context,
            false,
            title,
            targetLabel,
            groupId,
            assignmentId,
            0.0,
            durationSec
        );
        CoachWidgetRenderer.renderAll(context);
    }

    public static void scheduleNextBoundary(Context context) {
        if (context == null) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        long nextTriggerMs = computeNextBoundaryTimeMs(context, System.currentTimeMillis());
        Intent intent = new Intent(context, CoachWidgetActionReceiver.class);
        intent.setAction(ACTION_BOUNDARY_TICK);
        intent.setPackage(context.getPackageName());

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(context, REQ_BOUNDARY_ALARM, intent, flags);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextTriggerMs, pi);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, nextTriggerMs, pi);
        }
    }

    static long computeNextBoundaryTimeMs(Context context, long nowMs) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        int nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);

        Calendar midnight = Calendar.getInstance();
        midnight.setTimeInMillis(nowMs);
        midnight.add(Calendar.DAY_OF_YEAR, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 1);
        midnight.set(Calendar.MILLISECOND, 0);
        long earliestMs = midnight.getTimeInMillis();

        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        JSONArray blocks = group != null ? group.optJSONArray("blocks") : null;
        if (blocks != null) {
            int nextBoundaryMin = Integer.MAX_VALUE;
            for (int i = 0; i < blocks.length(); i++) {
                JSONObject b = blocks.optJSONObject(i);
                if (b == null) continue;
                int start = CoachWidgetRenderer.parseTimeMinutes(b.optString("startTime", ""));
                int end = CoachWidgetRenderer.parseTimeMinutes(b.optString("endTime", ""));
                if (start > nowMin && start < nextBoundaryMin) {
                    nextBoundaryMin = start;
                }
                if (end > nowMin && end < nextBoundaryMin) {
                    nextBoundaryMin = end;
                }
            }
            if (nextBoundaryMin < Integer.MAX_VALUE) {
                Calendar candidate = Calendar.getInstance();
                candidate.setTimeInMillis(nowMs);
                candidate.set(Calendar.HOUR_OF_DAY, nextBoundaryMin / 60);
                candidate.set(Calendar.MINUTE, nextBoundaryMin % 60);
                candidate.set(Calendar.SECOND, 1);
                candidate.set(Calendar.MILLISECOND, 0);
                long candidateMs = candidate.getTimeInMillis();
                if (candidateMs > nowMs && candidateMs < earliestMs) {
                    earliestMs = candidateMs;
                }
            }
        }
        return earliestMs;
    }
}
