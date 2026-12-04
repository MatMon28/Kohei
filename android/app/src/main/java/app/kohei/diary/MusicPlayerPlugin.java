package app.kohei.diary;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.common.util.concurrent.MoreExecutors;
import java.io.File;

@CapacitorPlugin(name = "KoheiMusicPlayer")
public class MusicPlayerPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;

    private double trimStartSec = 0.0;
    private double trimEndSec = 0.0;
    private double leadInSilenceSec = 0.0;
    private long leadInStartMs = 0L;
    private double leadInPausedSec = 0.0;
    private boolean inLeadIn = false;
    private boolean isPlaying = false;
    private String pendingRelativePath;
    private String pendingTitle;
    private String pendingArtist;

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isPlaying) return;
            if (inLeadIn) {
                double elapsed = (System.currentTimeMillis() - leadInStartMs) / 1000.0;
                if (elapsed >= leadInSilenceSec) {
                    inLeadIn = false;
                    leadInPausedSec = leadInSilenceSec;
                    startExoPlayerAt(trimStartSec);
                } else {
                    emitTime(elapsed, "lead-in");
                    handler.postDelayed(this, 60);
                }
                return;
            }
            ExoPlayer player = MusicPlaybackService.getSharedPlayer();
            if (player != null) {
                double posSec = player.getCurrentPosition() / 1000.0;
                if (trimEndSec > 0 && posSec >= trimEndSec) {
                    player.pause();
                    isPlaying = false;
                    notifyListeners("ended", new JSObject());
                    return;
                }
                double effectiveSec = leadInSilenceSec + Math.max(0.0, posSec - trimStartSec);
                emitTime(effectiveSec, player.isPlaying() ? "playing" : "paused");
                if (player.isPlaying()) {
                    handler.postDelayed(this, 80);
                }
            }
        }
    };

    private void emitTime(double effectiveSec, String status) {
        JSObject obj = new JSObject();
        obj.put("effectiveSec", effectiveSec);
        obj.put("status", status);
        notifyListeners("timeUpdate", obj);
    }

    private void emitState(String status) {
        JSObject obj = new JSObject();
        obj.put("status", status);
        notifyListeners("stateChange", obj);
    }

    private void ensureController(Runnable onReady) {
        if (controller != null) {
            onReady.run();
            return;
        }
        SessionToken token = new SessionToken(
            getContext(),
            new ComponentName(getContext(), MusicPlaybackService.class)
        );
        controllerFuture = new MediaController.Builder(getContext(), token).buildAsync();
        controllerFuture.addListener(() -> {
            try {
                controller = controllerFuture.get();
                controller.addListener(new Player.Listener() {
                    @Override
                    public void onPlaybackStateChanged(int playbackState) {
                        if (playbackState == Player.STATE_ENDED && isPlaying && !inLeadIn) {
                            isPlaying = false;
                            handler.removeCallbacks(tickRunnable);
                            notifyListeners("ended", new JSObject());
                        }
                    }

                    @Override
                    public void onIsPlayingChanged(boolean playing) {
                        if (!inLeadIn) {
                            isPlaying = playing;
                            emitState(playing ? "playing" : "paused");
                            if (playing) {
                                handler.removeCallbacks(tickRunnable);
                                handler.post(tickRunnable);
                            }
                        }
                    }
                });
                onReady.run();
            } catch (Exception ignored) {}
        }, MoreExecutors.directExecutor());
    }

    private void startExoPlayerAt(double rawSec) {
        ExoPlayer player = MusicPlaybackService.getSharedPlayer();
        if (player == null || pendingRelativePath == null) return;
        File file = new File(getContext().getFilesDir(), pendingRelativePath);
        MediaMetadata metadata = new MediaMetadata.Builder()
            .setTitle(pendingTitle != null ? pendingTitle : "Kohei")
            .setArtist(pendingArtist != null ? pendingArtist : "")
            .build();
        MediaItem item = new MediaItem.Builder()
            .setUri(Uri.fromFile(file))
            .setMediaMetadata(metadata)
            .build();
        player.setMediaItem(item);
        player.prepare();
        player.seekTo((long) (Math.max(0.0, rawSec) * 1000.0));
        player.setPlayWhenReady(true);
        emitState("playing");
        handler.removeCallbacks(tickRunnable);
        handler.post(tickRunnable);
    }

    @PluginMethod
    public void play(PluginCall call) {
        String rel = call.getString("relativePath");
        if (rel == null) {
            call.reject("Missing relativePath");
            return;
        }
        pendingRelativePath = rel;
        pendingTitle = call.getString("title", "");
        pendingArtist = call.getString("artist", "");
        trimStartSec = call.getDouble("trimStartSec", 0.0);
        trimEndSec = call.getDouble("trimEndSec", 0.0);
        leadInSilenceSec = call.getDouble("leadInSilenceSec", 0.0);
        leadInPausedSec = 0.0;

        handler.post(() -> ensureController(() -> {
            isPlaying = true;
            if (leadInSilenceSec > 0.0) {
                inLeadIn = true;
                leadInStartMs = System.currentTimeMillis();
                emitState("lead-in");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
            } else {
                inLeadIn = false;
                startExoPlayerAt(trimStartSec);
            }
            call.resolve();
        }));
    }

    @PluginMethod
    public void pause(PluginCall call) {
        handler.post(() -> {
            isPlaying = false;
            handler.removeCallbacks(tickRunnable);
            if (inLeadIn) {
                leadInPausedSec = (System.currentTimeMillis() - leadInStartMs) / 1000.0;
            }
            ExoPlayer player = MusicPlaybackService.getSharedPlayer();
            if (player != null) player.pause();
            emitState("paused");
            call.resolve();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        handler.post(() -> {
            isPlaying = true;
            if (inLeadIn && leadInPausedSec < leadInSilenceSec) {
                leadInStartMs = System.currentTimeMillis() - (long) (leadInPausedSec * 1000.0);
                emitState("lead-in");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
            } else {
                inLeadIn = false;
                ExoPlayer player = MusicPlaybackService.getSharedPlayer();
                if (player != null) {
                    player.setPlayWhenReady(true);
                    emitState("playing");
                    handler.removeCallbacks(tickRunnable);
                    handler.post(tickRunnable);
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        handler.post(() -> {
            isPlaying = false;
            inLeadIn = false;
            handler.removeCallbacks(tickRunnable);
            ExoPlayer player = MusicPlaybackService.getSharedPlayer();
            if (player != null) {
                player.stop();
                player.clearMediaItems();
            }
            emitState("idle");
            call.resolve();
        });
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        double effectiveSec = call.getDouble("effectiveSec", 0.0);
        handler.post(() -> {
            if (effectiveSec < leadInSilenceSec) {
                inLeadIn = true;
                leadInPausedSec = effectiveSec;
                leadInStartMs = System.currentTimeMillis() - (long) (effectiveSec * 1000.0);
                ExoPlayer player = MusicPlaybackService.getSharedPlayer();
                if (player != null) player.pause();
                emitTime(effectiveSec, isPlaying ? "lead-in" : "paused");
            } else {
                inLeadIn = false;
                leadInPausedSec = leadInSilenceSec;
                double rawTarget = trimStartSec + (effectiveSec - leadInSilenceSec);
                ExoPlayer player = MusicPlaybackService.getSharedPlayer();
                if (player != null) {
                    player.seekTo((long) (Math.max(trimStartSec, rawTarget) * 1000.0));
                    if (isPlaying && !player.isPlaying()) player.setPlayWhenReady(true);
                }
                emitTime(effectiveSec, isPlaying ? "playing" : "paused");
            }
            call.resolve();
        });
    }
}
