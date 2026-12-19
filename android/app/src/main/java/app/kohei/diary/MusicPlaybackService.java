package app.kohei.diary;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.OptIn;
import androidx.core.content.ContextCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import java.io.File;
import org.json.JSONObject;

@OptIn(markerClass = UnstableApi.class)
public class MusicPlaybackService extends MediaSessionService {
    public static final String ACTION_WIDGET_MUSIC_NEXT = "app.kohei.diary.widget.MUSIC_NEXT";
    public static final String ACTION_WIDGET_MUSIC_PREV = "app.kohei.diary.widget.MUSIC_PREV";
    private static final String TAG = "MusicPlaybackService";

    public interface SkipListener {
        void onNext();
        void onPrev();
    }

    private static final class PendingWidgetTrack {
        final File audioFile;
        final String title;
        final String artist;
        final double trimStartSec;
        final double trimEndSec;

        PendingWidgetTrack(File audioFile, String title, String artist, double trimStartSec, double trimEndSec) {
            this.audioFile = audioFile;
            this.title = title;
            this.artist = artist;
            this.trimStartSec = trimStartSec;
            this.trimEndSec = trimEndSec;
        }
    }

    private MediaSession mediaSession;
    private static ExoPlayer sharedPlayer;
    private static MusicPlaybackService instance;
    private static volatile SkipListener skipListener;

    private static final Handler widgetHandler = new Handler(Looper.getMainLooper());
    private static volatile PendingWidgetTrack pendingWidgetTrack;
    private static volatile boolean widgetTrackActive = false;
    private static volatile String activeWidgetTitle = "";
    private static volatile String activeWidgetArtist = "";
    private static volatile double activeWidgetTrimStartSec = 0.0;
    private static volatile double activeWidgetTrimEndSec = 0.0;
    private static volatile Context widgetAppContext;

    private static final Runnable widgetTrimEndRunnable = new Runnable() {
        @Override
        public void run() {
            ExoPlayer player = sharedPlayer;
            if (!widgetTrackActive || player == null || activeWidgetTrimEndSec <= 0.0) {
                return;
            }
            double posSec = player.getCurrentPosition() / 1000.0;
            if (posSec >= activeWidgetTrimEndSec) {
                player.pause();
                syncWidgetMusicPlaying(widgetAppContext, false, posSec);
                return;
            }
            if (player.isPlaying()) {
                widgetHandler.postDelayed(this, 150L);
            }
        }
    };

    public static void setSkipListener(SkipListener listener) {
        skipListener = listener;
    }

    public static ExoPlayer getSharedPlayer() {
        return sharedPlayer;
    }

    public static MusicPlaybackService getInstance() {
        return instance;
    }

    public static void playWidgetTrack(
        Context context,
        File audioFile,
        String title,
        String artist,
        double trimStartSec,
        double trimEndSec
    ) {
        if (context == null || audioFile == null || !audioFile.isFile()) {
            return;
        }
        final Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        widgetAppContext = appCtx;
        final PendingWidgetTrack track = new PendingWidgetTrack(
            audioFile,
            title != null ? title : "",
            artist != null ? artist : "",
            Math.max(0.0, trimStartSec),
            Math.max(0.0, trimEndSec)
        );
        pendingWidgetTrack = track;

        widgetHandler.post(() -> {
            ExoPlayer player = sharedPlayer;
            if (player != null) {
                pendingWidgetTrack = null;
                loadAndPlayWidgetTrack(appCtx, player, track);
                return;
            }
            Intent serviceIntent = new Intent(appCtx, MusicPlaybackService.class);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ContextCompat.startForegroundService(appCtx, serviceIntent);
                } else {
                    appCtx.startService(serviceIntent);
                }
            } catch (RuntimeException e) {
                Log.w(TAG, "Unable to start MusicPlaybackService from widget", e);
            }
        });
    }

    public static void toggleWidgetPause(Context context) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        widgetAppContext = appCtx;
        widgetHandler.post(() -> {
            ExoPlayer player = sharedPlayer;
            if (player == null) {
                syncWidgetMusicPlaying(appCtx, false, 0.0);
                return;
            }
            if (player.isPlaying() || player.getPlayWhenReady()) {
                widgetHandler.removeCallbacks(widgetTrimEndRunnable);
                player.pause();
                syncWidgetMusicPlaying(appCtx, false, player.getCurrentPosition() / 1000.0);
            } else if (player.getMediaItemCount() > 0) {
                if (player.getPlaybackState() == Player.STATE_ENDED) {
                    player.seekTo((long) (Math.max(0.0, activeWidgetTrimStartSec) * 1000.0));
                }
                player.setPlayWhenReady(true);
                player.play();
                syncWidgetMusicPlaying(appCtx, true, player.getCurrentPosition() / 1000.0);
                if (widgetTrackActive && activeWidgetTrimEndSec > 0.0) {
                    widgetHandler.removeCallbacks(widgetTrimEndRunnable);
                    widgetHandler.postDelayed(widgetTrimEndRunnable, 150L);
                }
            }
        });
    }

    public static void stopWidgetPlayback(Context context) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        widgetAppContext = appCtx;
        pendingWidgetTrack = null;
        widgetHandler.post(() -> {
            widgetTrackActive = false;
            widgetHandler.removeCallbacks(widgetTrimEndRunnable);
            ExoPlayer player = sharedPlayer;
            if (player != null) {
                player.stop();
                player.clearMediaItems();
            }
            syncWidgetMusicPlaying(appCtx, false, 0.0);
        });
    }

    private static void loadAndPlayWidgetTrack(Context appCtx, ExoPlayer player, PendingWidgetTrack track) {
        widgetTrackActive = true;
        activeWidgetTitle = track.title;
        activeWidgetArtist = track.artist;
        activeWidgetTrimStartSec = track.trimStartSec;
        activeWidgetTrimEndSec = track.trimEndSec;
        widgetHandler.removeCallbacks(widgetTrimEndRunnable);

        MediaMetadata metadata = new MediaMetadata.Builder()
            .setTitle(track.title.isEmpty() ? "Kohei" : track.title)
            .setArtist(track.artist)
            .build();
        MediaItem item = new MediaItem.Builder()
            .setUri(Uri.fromFile(track.audioFile))
            .setMediaMetadata(metadata)
            .build();
        player.setMediaItem(item);
        player.prepare();
        player.seekTo((long) (track.trimStartSec * 1000.0));
        player.setPlayWhenReady(true);
        player.play();

        syncWidgetMusicPlaying(appCtx, true, track.trimStartSec);
        if (track.trimEndSec > 0.0) {
            widgetHandler.postDelayed(widgetTrimEndRunnable, 150L);
        }
    }

    private static void syncWidgetMusicPlaying(Context appCtx, boolean playing, double positionSec) {
        if (appCtx == null) return;
        JSONObject existing = CoachWidgetStore.getMusicState(appCtx);
        String title = !activeWidgetTitle.isEmpty() ? activeWidgetTitle : existing.optString("title", "");
        String targetLabel = !activeWidgetArtist.isEmpty() ? activeWidgetArtist : existing.optString("targetLabel", "");
        CoachWidgetStore.setMusicState(
            appCtx,
            playing,
            title,
            targetLabel,
            existing.optString("groupId", ""),
            existing.optString("assignmentId", ""),
            Math.max(0.0, positionSec),
            existing.optDouble("durationSec", 0.0)
        );
        CoachWidgetTimerController.notifyWidgetsUpdated(appCtx);
    }

    private void broadcastWidgetSkip(String action) {
        Intent intent = new Intent(action);
        intent.setPackage(getPackageName());
        sendBroadcast(intent);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        widgetAppContext = getApplicationContext();
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();
        ExoPlayer player = new ExoPlayer.Builder(this)
            .setAudioAttributes(attrs, true)
            .setHandleAudioBecomingNoisy(true)
            .build();
        player.setRepeatMode(Player.REPEAT_MODE_OFF);
        player.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                if (widgetTrackActive && skipListener == null) {
                    syncWidgetMusicPlaying(widgetAppContext, isPlaying, player.getCurrentPosition() / 1000.0);
                    if (isPlaying && activeWidgetTrimEndSec > 0.0) {
                        widgetHandler.removeCallbacks(widgetTrimEndRunnable);
                        widgetHandler.postDelayed(widgetTrimEndRunnable, 150L);
                    } else if (!isPlaying) {
                        widgetHandler.removeCallbacks(widgetTrimEndRunnable);
                    }
                }
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_ENDED && widgetTrackActive && skipListener == null) {
                    widgetHandler.removeCallbacks(widgetTrimEndRunnable);
                    syncWidgetMusicPlaying(widgetAppContext, false, player.getCurrentPosition() / 1000.0);
                }
            }
        });
        sharedPlayer = player;
        ForwardingPlayer sessionPlayer = new ForwardingPlayer(player) {
            @Override
            public boolean isCommandAvailable(int command) {
                if (command == COMMAND_SEEK_TO_NEXT
                    || command == COMMAND_SEEK_TO_NEXT_MEDIA_ITEM
                    || command == COMMAND_SEEK_TO_PREVIOUS
                    || command == COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM) {
                    return true;
                }
                return super.isCommandAvailable(command);
            }

            @Override
            public Commands getAvailableCommands() {
                return super.getAvailableCommands().buildUpon()
                    .addAll(
                        COMMAND_SEEK_TO_NEXT,
                        COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
                        COMMAND_SEEK_TO_PREVIOUS,
                        COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM
                    )
                    .build();
            }

            @Override
            public void seekToNext() {
                SkipListener listener = skipListener;
                if (listener != null) {
                    listener.onNext();
                } else {
                    broadcastWidgetSkip(ACTION_WIDGET_MUSIC_NEXT);
                }
            }

            @Override
            public void seekToNextMediaItem() {
                seekToNext();
            }

            @Override
            public void seekToPrevious() {
                SkipListener listener = skipListener;
                if (listener != null) {
                    listener.onPrev();
                } else {
                    broadcastWidgetSkip(ACTION_WIDGET_MUSIC_PREV);
                }
            }

            @Override
            public void seekToPreviousMediaItem() {
                seekToPrevious();
            }
        };
        mediaSession = new MediaSession.Builder(this, sessionPlayer).build();

        PendingWidgetTrack pending = pendingWidgetTrack;
        if (pending != null) {
            pendingWidgetTrack = null;
            loadAndPlayWidgetTrack(widgetAppContext, player, pending);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        int result = super.onStartCommand(intent, flags, startId);
        PendingWidgetTrack pending = pendingWidgetTrack;
        ExoPlayer player = sharedPlayer;
        if (pending != null && player != null) {
            pendingWidgetTrack = null;
            loadAndPlayWidgetTrack(widgetAppContext, player, pending);
        }
        return result;
    }

    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        Player player = mediaSession != null ? mediaSession.getPlayer() : null;
        if (player == null || !player.getPlayWhenReady()) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        widgetHandler.removeCallbacks(widgetTrimEndRunnable);
        widgetTrackActive = false;
        if (mediaSession != null) {
            mediaSession.getPlayer().release();
            mediaSession.release();
            mediaSession = null;
        }
        sharedPlayer = null;
        instance = null;
        super.onDestroy();
    }
}
