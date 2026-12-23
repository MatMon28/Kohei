package app.kohei.diary;

import android.content.ComponentName;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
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
    private static final double START_BEEP_PRE_SILENCE_SEC = 0.5;
    private static final double START_BEEP_TONE_SEC = 0.45;
    private static final double START_BEEP_POST_SILENCE_SEC = 0.5;
    private static final double START_BEEP_TOTAL_SEC =
        START_BEEP_PRE_SILENCE_SEC + START_BEEP_TONE_SEC + START_BEEP_POST_SILENCE_SEC;
    private static final long LEAD_IN_TICK_MS = 40L;
    private static final int BEEP_SAMPLE_RATE = 44100;
    private static final double BEEP_FREQ_HZ = 1000.0;
    private static final double BEEP_FADE_IN_SEC = 0.008;
    private static final double BEEP_FADE_OUT_SEC = 0.015;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Object beepLock = new Object();
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private boolean destroyed = false;

    private double trimStartSec = 0.0;
    private double trimEndSec = 0.0;
    private double leadInSilenceSec = 0.0;
    private boolean startBeep = false;
    private boolean beepPlayed = false;
    private double preAudioSec = 0.0;
    private long leadInStartMs = 0L;
    private double leadInPausedSec = 0.0;
    private boolean inLeadIn = false;
    private boolean isPlaying = false;
    private String pendingRelativePath;
    private String pendingTitle;
    private String pendingArtist;
    private AudioTrack activeBeepTrack;
    private Thread activeBeepThread;
    private long beepGeneration = 0L;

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
                if (startBeep && !beepPlayed && elapsed >= START_BEEP_PRE_SILENCE_SEC) {
                    beepPlayed = true;
                    playFloorBeepTone();
                }
                if (elapsed >= preAudioSec) {
                    inLeadIn = false;
                    leadInPausedSec = preAudioSec;
                    startPlaybackAt(trimStartSec);
                } else {
                    emitTime(elapsed, "lead-in");
                    handler.postDelayed(this, LEAD_IN_TICK_MS);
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
                double effectiveSec = preAudioSec + Math.max(0.0, posSec - trimStartSec);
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
        beepPlayed = false;
        handler.removeCallbacksAndMessages(null);
        stopFloorBeepTone();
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

    private void releaseBeepResources(AudioTrack track, Thread thread) {
        if (thread != null) {
            thread.interrupt();
        }
        if (track != null) {
            try {
                if (track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                    track.stop();
                }
            } catch (IllegalStateException ignored) {
                // Already stopped or released.
            }
            try {
                track.release();
            } catch (IllegalStateException ignored) {
                // Already released.
            }
        }
    }

    private void stopFloorBeepTone() {
        final AudioTrack trackToStop;
        final Thread threadToInterrupt;
        synchronized (beepLock) {
            beepGeneration++;
            trackToStop = activeBeepTrack;
            activeBeepTrack = null;
            threadToInterrupt = activeBeepThread;
            activeBeepThread = null;
        }
        releaseBeepResources(trackToStop, threadToInterrupt);
    }

    private void playFloorBeepTone() {
        final AudioTrack prevTrack;
        final Thread prevThread;
        final long gen;
        synchronized (beepLock) {
            prevTrack = activeBeepTrack;
            activeBeepTrack = null;
            prevThread = activeBeepThread;
            beepGeneration++;
            gen = beepGeneration;
        }
        releaseBeepResources(prevTrack, prevThread);

        Thread beepThread = new Thread(() -> runFloorBeepTone(gen), "KoheiFloorBeep");
        beepThread.setDaemon(true);
        synchronized (beepLock) {
            if (gen != beepGeneration || destroyed) {
                return;
            }
            activeBeepThread = beepThread;
        }
        beepThread.start();
    }

    private void runFloorBeepTone(long gen) {
        int numSamples = (int) Math.round(BEEP_SAMPLE_RATE * START_BEEP_TONE_SEC);
        int fadeInSamples = Math.max(1, (int) Math.round(BEEP_SAMPLE_RATE * BEEP_FADE_IN_SEC));
        int fadeOutSamples = Math.max(1, (int) Math.round(BEEP_SAMPLE_RATE * BEEP_FADE_OUT_SEC));
        short[] pcm = new short[numSamples];
        double twoPiFOverSr = 2.0 * Math.PI * BEEP_FREQ_HZ / BEEP_SAMPLE_RATE;
        double amplitude = 0.9 * Short.MAX_VALUE;
        for (int i = 0; i < numSamples; i++) {
            double env = 1.0;
            if (i < fadeInSamples) {
                env = (double) i / fadeInSamples;
            } else if (i >= numSamples - fadeOutSamples) {
                env = (double) (numSamples - 1 - i) / fadeOutSamples;
            }
            double sample = Math.sin(twoPiFOverSr * i) * env * amplitude;
            int clamped = (int) Math.round(Math.max(Short.MIN_VALUE, Math.min(Short.MAX_VALUE, sample)));
            pcm[i] = (short) clamped;
        }

        AudioTrack track = null;
        try {
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
            AudioFormat format = new AudioFormat.Builder()
                .setSampleRate(BEEP_SAMPLE_RATE)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();
            track = new AudioTrack(
                attrs,
                format,
                numSamples * 2,
                AudioTrack.MODE_STATIC,
                AudioManager.AUDIO_SESSION_ID_GENERATE
            );
            if (track.getState() != AudioTrack.STATE_INITIALIZED) {
                track.release();
                track = null;
                return;
            }
            int written = track.write(pcm, 0, pcm.length);
            if (written < 0) {
                track.release();
                track = null;
                return;
            }

            synchronized (beepLock) {
                if (gen != beepGeneration || destroyed || Thread.currentThread().isInterrupted()) {
                    track.release();
                    track = null;
                    return;
                }
                activeBeepTrack = track;
            }

            track.play();
            long deadlineMs = System.currentTimeMillis()
                + (long) Math.ceil(START_BEEP_TONE_SEC * 1000.0)
                + 600L;
            while (System.currentTimeMillis() < deadlineMs && !Thread.currentThread().isInterrupted()) {
                synchronized (beepLock) {
                    if (gen != beepGeneration || destroyed || activeBeepTrack != track) {
                        return;
                    }
                }
                if (track.getPlaybackHeadPosition() >= numSamples) {
                    break;
                }
                Thread.sleep(25L);
            }
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        } catch (RuntimeException ignored) {
            // Ignore audio device errors so lead-in playback continues cleanly.
        } finally {
            AudioTrack trackToRelease = null;
            synchronized (beepLock) {
                if (activeBeepTrack == track) {
                    activeBeepTrack = null;
                    trackToRelease = track;
                }
                if (activeBeepThread == Thread.currentThread()) {
                    activeBeepThread = null;
                }
            }
            if (trackToRelease != null) {
                releaseBeepResources(trackToRelease, null);
            }
        }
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
        leadInSilenceSec = Math.max(0.0, call.getDouble("leadInSilenceSec", 0.0));
        startBeep = Boolean.TRUE.equals(call.getBoolean("startBeep", false));
        preAudioSec = (startBeep ? START_BEEP_TOTAL_SEC : 0.0) + Math.max(0.0, leadInSilenceSec);
        beepPlayed = false;
        leadInPausedSec = 0.0;

        handler.post(() -> {
            stopFloorBeepTone();
            ensureController(call, () -> {
                isPlaying = true;
                if (preAudioSec > 0.0) {
                    MediaController mc = controller;
                    if (mc != null) mc.pause();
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
            });
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        handler.post(() -> {
            isPlaying = false;
            handler.removeCallbacks(tickRunnable);
            stopFloorBeepTone();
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
            if (inLeadIn && leadInPausedSec < preAudioSec) {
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
            beepPlayed = false;
            leadInPausedSec = 0.0;
            handler.removeCallbacks(tickRunnable);
            stopFloorBeepTone();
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
        double effectiveSec = Math.max(0.0, call.getDouble("effectiveSec", 0.0));
        handler.post(() -> {
            if (effectiveSec < preAudioSec) {
                inLeadIn = true;
                beepPlayed = effectiveSec >= START_BEEP_PRE_SILENCE_SEC;
                stopFloorBeepTone();
                leadInPausedSec = effectiveSec;
                leadInStartMs = System.currentTimeMillis() - (long) (effectiveSec * 1000.0);
                MediaController mc = controller;
                if (mc != null) mc.pause();
                emitTime(effectiveSec, isPlaying ? "lead-in" : "paused");
                if (isPlaying) {
                    handler.removeCallbacks(tickRunnable);
                    handler.postDelayed(tickRunnable, LEAD_IN_TICK_MS);
                }
            } else {
                inLeadIn = false;
                beepPlayed = true;
                stopFloorBeepTone();
                leadInPausedSec = preAudioSec;
                double rawTarget = trimStartSec + (effectiveSec - preAudioSec);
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
