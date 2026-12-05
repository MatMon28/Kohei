package app.kohei.diary;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.File;

@CapacitorPlugin(name = "KoheiMusicPlayer")
public class MusicPlayerPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private boolean destroyed = false;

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

    private final MusicPlaybackService.SkipListener skipListener = new MusicPlaybackService.SkipListener() {
        @Override
        public void onNext() {
            handler.post(() -> {
                if (!destroyed) {
                    notifyListeners("nextTrack", new JSObject());
                }
            });
        }

        @Override
        public void onPrev() {
            handler.post(() -> {
                if (!destroyed) {
                    notifyListeners("prevTrack", new JSObject());
                }
            });
        }
    };

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isPlaying || destroyed) return;
            if (inLeadIn) {
                double elapsed = (System.currentTimeMillis() - leadInStartMs) / 1000.0;
                if (elapsed >= leadInSilenceSec) {
                    inLeadIn = false;
                    leadInPausedSec = leadInSilenceSec;
                    startPlaybackAt(trimStartSec);
                } else {
                    emitTime(elapsed, "lead-in");
                    handler.postDelayed(this, 60);
                }
                return;
            }
            MediaController mc = controller;
            if (mc != null) {
                double posSec = mc.getCurrentPosition() / 1000.0;
                if (trimEndSec > 0 && posSec >= trimEndSec) {
                    mc.pause();
                    isPlaying = false;
                    notifyListeners("ended", new JSObject());
                    return;
                }
                double effectiveSec = leadInSilenceSec + Math.max(0.0, posSec - trimStartSec);
                emitTime(effectiveSec, mc.isPlaying() ? "playing" : "paused");
                if (mc.isPlaying()) {
                    handler.postDelayed(this, 80);
                }
            }
        }
    };

    @Override
    public void load() {
        super.load();
        destroyed = false;
        MusicPlaybackService.setSkipListener(skipListener);
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        isPlaying = false;
        inLeadIn = false;
        handler.removeCallbacksAndMessages(null);
        MusicPlaybackService.setSkipListener(null);
        if (controller != null) {
            controller.release();
            controller = null;
        }
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        super.handleOnDestroy();
    }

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

    private void ensureController(PluginCall call, Runnable onReady) {
        if (destroyed) {
            if (call != null) call.reject("Plugin destroyed");
            return;
        }
        MusicPlaybackService.setSkipListener(skipListener);
        if (controller != null) {
            onReady.run();
            return;
        }
        Context ctx = getContext();
        if (ctx == null) {
            isPlaying = false;
            inLeadIn = false;
            if (call != null) call.reject("Missing context");
            return;
        }
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        SessionToken token = new SessionToken(
            ctx,
            new ComponentName(ctx, MusicPlaybackService.class)
        );
        ListenableFuture<MediaController> future = new MediaController.Builder(ctx, token).buildAsync();
        controllerFuture = future;
        future.addListener(() -> {
            try {
                MediaController built = future.get();
                if (destroyed) {
                    if (built != null) built.release();
                    return;
                }
                controller = built;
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
            } catch (Exception e) {
                isPlaying = false;
                inLeadIn = false;
                controller = null;
                if (controllerFuture == future) {
                    controllerFuture = null;
                }
                emitState("idle");
                if (call != null) {
                    call.reject("Failed to connect to music playback service", e);
                }
            }
        }, ContextCompat.getMainExecutor(ctx));
    }

    private void startPlaybackAt(double rawSec) {
        MediaController mc = controller;
        Context ctx = getContext();
        if (mc == null || ctx == null || pendingRelativePath == null) {
            isPlaying = false;
            emitState("paused");
            return;
        }
        File audioDir = new File(ctx.getFilesDir(), "audio");
        File file = new File(ctx.getFilesDir(), pendingRelativePath);
        try {
            if (!file.getCanonicalPath().startsWith(audioDir.getCanonicalPath() + File.separator)) {
                isPlaying = false;
                emitState("paused");
                return;
            }
        } catch (java.io.IOException e) {
            isPlaying = false;
            emitState("paused");
            return;
        }
        MediaMetadata metadata = new MediaMetadata.Builder()
            .setTitle(pendingTitle != null ? pendingTitle : "Kohei")
            .setArtist(pendingArtist != null ? pendingArtist : "")
            .build();
        MediaItem item = new MediaItem.Builder()
            .setUri(Uri.fromFile(file))
            .setMediaMetadata(metadata)
            .build();
        mc.setMediaItem(item);
        mc.prepare();
        mc.seekTo((long) (Math.max(0.0, rawSec) * 1000.0));
        mc.setPlayWhenReady(true);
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

        handler.post(() -> ensureController(call, () -> {
            isPlaying = true;
            if (leadInSilenceSec > 0.0) {
                inLeadIn = true;
                leadInStartMs = System.currentTimeMillis();
                emitState("lead-in");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
            } else {
                inLeadIn = false;
                startPlaybackAt(trimStartSec);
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
            MediaController mc = controller;
            if (mc != null) mc.pause();
            emitState("paused");
            call.resolve();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        handler.post(() -> {
            if (inLeadIn && leadInPausedSec < leadInSilenceSec) {
                isPlaying = true;
                leadInStartMs = System.currentTimeMillis() - (long) (leadInPausedSec * 1000.0);
                emitState("lead-in");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
            } else {
                inLeadIn = false;
                MediaController mc = controller;
                if (mc != null) {
                    isPlaying = true;
                    mc.setPlayWhenReady(true);
                    emitState("playing");
                    handler.removeCallbacks(tickRunnable);
                    handler.post(tickRunnable);
                } else {
                    isPlaying = false;
                    emitState("paused");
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
            MediaController mc = controller;
            if (mc != null) {
                mc.stop();
                mc.clearMediaItems();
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
                MediaController mc = controller;
                if (mc != null) mc.pause();
                emitTime(effectiveSec, isPlaying ? "lead-in" : "paused");
            } else {
                inLeadIn = false;
                leadInPausedSec = leadInSilenceSec;
                double rawTarget = trimStartSec + (effectiveSec - leadInSilenceSec);
                MediaController mc = controller;
                if (mc != null) {
                    mc.seekTo((long) (Math.max(trimStartSec, rawTarget) * 1000.0));
                    if (isPlaying && !mc.isPlaying()) mc.setPlayWhenReady(true);
                }
                emitTime(effectiveSec, isPlaying ? "playing" : "paused");
            }
            call.resolve();
        });
    }
}
