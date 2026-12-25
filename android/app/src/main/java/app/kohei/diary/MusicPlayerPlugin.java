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
import androidx.media3.common.PlaybackException;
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
    private static final long PLAY_TRANSITION_GRACE_MS = 1500L;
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
    private boolean playRequested = false;
    private long playRequestedAtMs = 0L;
    private boolean mediaLoaded = false;
    private double pendingRawSeekSec = -1.0;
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
            if ((!isPlaying && !playRequested) || destroyed) return;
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
            if (mc == null) {
                isPlaying = false;
                playRequested = false;
                emitState("paused");
                return;
            }
            int state = mc.getPlaybackState();
            boolean mcPlaying = mc.isPlaying();
            boolean withinGrace = (System.currentTimeMillis() - playRequestedAtMs) < PLAY_TRANSITION_GRACE_MS;
            boolean pendingStart = playRequested && (
                (mc.getPlayWhenReady() && (state == Player.STATE_BUFFERING || state == Player.STATE_READY))
                || (withinGrace && state != Player.STATE_ENDED)
            );
            double posSec = mc.getCurrentPosition() / 1000.0;
            if (trimEndSec > 0.0 && mediaLoaded && mcPlaying && posSec >= trimEndSec) {
                mc.pause();
                isPlaying = false;
                playRequested = false;
                notifyListeners("ended", new JSObject());
                return;
            }
            double effectiveSec = preAudioSec + Math.max(0.0, posSec - trimStartSec);
            if (mcPlaying || pendingStart) {
                emitTime(effectiveSec, "playing");
                handler.postDelayed(this, 80);
            } else {
                isPlaying = false;
                playRequested = false;
                emitTime(effectiveSec, "paused");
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
        playRequested = false;
        inLeadIn = false;
        mediaLoaded = false;
        pendingRawSeekSec = -1.0;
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
                        if (playbackState == Player.STATE_ENDED && (isPlaying || playRequested) && !inLeadIn) {
                            isPlaying = false;
                            playRequested = false;
                            handler.removeCallbacks(tickRunnable);
                            notifyListeners("ended", new JSObject());
                        }
                    }

                    @Override
                    public void onIsPlayingChanged(boolean playing) {
                        if (inLeadIn) return;
                        if (playing) {
                            isPlaying = true;
                            playRequested = true;
                            emitState("playing");
                            handler.removeCallbacks(tickRunnable);
                            handler.post(tickRunnable);
                            return;
                        }
                        MediaController mc = controller;
                        int state = mc != null ? mc.getPlaybackState() : Player.STATE_IDLE;
                        boolean withinGrace =
                            (System.currentTimeMillis() - playRequestedAtMs) < PLAY_TRANSITION_GRACE_MS;
                        boolean stillExpectingPlay = playRequested && mc != null && (
                            (mc.getPlayWhenReady() && (state == Player.STATE_BUFFERING || state == Player.STATE_READY))
                            || (withinGrace && state != Player.STATE_ENDED)
                        );
                        if (stillExpectingPlay) {
                            return;
                        }
                        if (playRequested && state == Player.STATE_ENDED) {
                            return;
                        }
                        isPlaying = false;
                        playRequested = false;
                        handler.removeCallbacks(tickRunnable);
                        emitState("paused");
                    }

                    @Override
                    public void onPlayerError(PlaybackException error) {
                        if (!inLeadIn) {
                            isPlaying = false;
                            playRequested = false;
                            handler.removeCallbacks(tickRunnable);
                            emitState("paused");
                        }
                    }
                });
                onReady.run();
            } catch (Exception e) {
                isPlaying = false;
                playRequested = false;
                inLeadIn = false;
                mediaLoaded = false;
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
            playRequested = false;
            mediaLoaded = false;
            emitState("paused");
            return;
        }
        File audioDir = new File(ctx.getFilesDir(), "audio");
        File file = new File(ctx.getFilesDir(), pendingRelativePath);
        try {
            if (!file.getCanonicalPath().startsWith(audioDir.getCanonicalPath() + File.separator)) {
                isPlaying = false;
                playRequested = false;
                mediaLoaded = false;
                emitState("paused");
                return;
            }
        } catch (java.io.IOException e) {
            isPlaying = false;
            playRequested = false;
            mediaLoaded = false;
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
        mediaLoaded = true;
        pendingRawSeekSec = -1.0;
        isPlaying = true;
        playRequested = true;
        playRequestedAtMs = System.currentTimeMillis();
        mc.setMediaItem(item);
        mc.seekTo((long) (Math.max(0.0, rawSec) * 1000.0));
        mc.prepare();
        mc.setPlayWhenReady(true);
        mc.play();
        emitState("playing");
        handler.removeCallbacks(tickRunnable);
        handler.post(tickRunnable);
    }

    @PluginMethod
    public void play(PluginCall call) {
        final String rel = call.getString("relativePath");
        if (rel == null) {
            call.reject("Missing relativePath");
            return;
        }
        final String title = call.getString("title", "");
        final String artist = call.getString("artist", "");
        final double nextTrimStart = call.getDouble("trimStartSec", 0.0);
        final double nextTrimEnd = call.getDouble("trimEndSec", 0.0);
        final double nextLeadIn = Math.max(0.0, call.getDouble("leadInSilenceSec", 0.0));
        final boolean nextStartBeep = Boolean.TRUE.equals(call.getBoolean("startBeep", false));
        final double startEffectiveSec = Math.max(0.0, call.getDouble("startEffectiveSec", 0.0));

        handler.post(() -> {
            pendingRelativePath = rel;
            pendingTitle = title;
            pendingArtist = artist;
            trimStartSec = nextTrimStart;
            trimEndSec = nextTrimEnd;
            leadInSilenceSec = nextLeadIn;
            startBeep = nextStartBeep;
            preAudioSec = (startBeep ? START_BEEP_TOTAL_SEC : 0.0) + Math.max(0.0, leadInSilenceSec);
            mediaLoaded = false;
            pendingRawSeekSec = -1.0;
            stopFloorBeepTone();

            ensureController(call, () -> {
                isPlaying = true;
                playRequested = true;
                playRequestedAtMs = System.currentTimeMillis();
                if (startEffectiveSec < preAudioSec) {
                    MediaController mc = controller;
                    if (mc != null) mc.pause();
                    inLeadIn = true;
                    leadInPausedSec = startEffectiveSec;
                    beepPlayed = startEffectiveSec >= START_BEEP_PRE_SILENCE_SEC;
                    leadInStartMs = System.currentTimeMillis() - (long) (startEffectiveSec * 1000.0);
                    emitState("lead-in");
                    handler.removeCallbacks(tickRunnable);
                    handler.post(tickRunnable);
                } else {
                    inLeadIn = false;
                    leadInPausedSec = preAudioSec;
                    beepPlayed = true;
                    double rawStart = trimStartSec + Math.max(0.0, startEffectiveSec - preAudioSec);
                    startPlaybackAt(rawStart);
                }
                call.resolve();
            });
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        handler.post(() -> {
            isPlaying = false;
            playRequested = false;
            handler.removeCallbacks(tickRunnable);
            stopFloorBeepTone();
            if (inLeadIn) {
                leadInPausedSec = Math.max(
                    0.0,
                    Math.min(preAudioSec, (System.currentTimeMillis() - leadInStartMs) / 1000.0)
                );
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
                playRequested = true;
                playRequestedAtMs = System.currentTimeMillis();
                beepPlayed = leadInPausedSec >= START_BEEP_PRE_SILENCE_SEC;
                leadInStartMs = System.currentTimeMillis() - (long) (leadInPausedSec * 1000.0);
                emitState("lead-in");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
                call.resolve();
                return;
            }

            inLeadIn = false;
            if (pendingRelativePath == null) {
                isPlaying = false;
                playRequested = false;
                emitState("paused");
                call.resolve();
                return;
            }

            ensureController(call, () -> {
                MediaController mc = controller;
                if (mc == null) {
                    isPlaying = false;
                    playRequested = false;
                    emitState("paused");
                    call.resolve();
                    return;
                }
                if (!mediaLoaded || mc.getMediaItemCount() == 0) {
                    double startAt = pendingRawSeekSec >= 0.0 ? pendingRawSeekSec : trimStartSec;
                    pendingRawSeekSec = -1.0;
                    startPlaybackAt(startAt);
                    call.resolve();
                    return;
                }

                int state = mc.getPlaybackState();
                double posSec = mc.getCurrentPosition() / 1000.0;
                boolean atEnd = state == Player.STATE_ENDED
                    || (trimEndSec > 0.0 && posSec >= trimEndSec - 0.05);

                if (atEnd) {
                    if (preAudioSec > 0.0) {
                        mc.pause();
                        mc.seekTo((long) (Math.max(0.0, trimStartSec) * 1000.0));
                        inLeadIn = true;
                        beepPlayed = false;
                        leadInPausedSec = 0.0;
                        leadInStartMs = System.currentTimeMillis();
                        isPlaying = true;
                        playRequested = true;
                        playRequestedAtMs = System.currentTimeMillis();
                        emitState("lead-in");
                        handler.removeCallbacks(tickRunnable);
                        handler.post(tickRunnable);
                        call.resolve();
                        return;
                    }
                    mc.seekTo((long) (Math.max(0.0, trimStartSec) * 1000.0));
                }

                if (state == Player.STATE_IDLE || state == Player.STATE_ENDED) {
                    mc.prepare();
                }
                if (pendingRawSeekSec >= 0.0) {
                    mc.seekTo((long) (Math.max(0.0, pendingRawSeekSec) * 1000.0));
                    pendingRawSeekSec = -1.0;
                }
                isPlaying = true;
                playRequested = true;
                playRequestedAtMs = System.currentTimeMillis();
                mc.setPlayWhenReady(true);
                mc.play();
                emitState("playing");
                handler.removeCallbacks(tickRunnable);
                handler.post(tickRunnable);
                call.resolve();
            });
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        handler.post(() -> {
            isPlaying = false;
            playRequested = false;
            inLeadIn = false;
            mediaLoaded = false;
            beepPlayed = false;
            leadInPausedSec = 0.0;
            pendingRawSeekSec = -1.0;
            pendingRelativePath = null;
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
        final double effectiveSec = Math.max(0.0, call.getDouble("effectiveSec", 0.0));
        handler.post(() -> {
            boolean active = isPlaying || playRequested;
            if (effectiveSec < preAudioSec) {
                inLeadIn = true;
                beepPlayed = effectiveSec >= START_BEEP_PRE_SILENCE_SEC;
                stopFloorBeepTone();
                leadInPausedSec = effectiveSec;
                leadInStartMs = System.currentTimeMillis() - (long) (effectiveSec * 1000.0);
                pendingRawSeekSec = -1.0;
                MediaController mc = controller;
                if (mc != null) mc.pause();
                emitTime(effectiveSec, active ? "lead-in" : "paused");
                if (active) {
                    handler.removeCallbacks(tickRunnable);
                    handler.postDelayed(tickRunnable, LEAD_IN_TICK_MS);
                }
            } else {
                inLeadIn = false;
                beepPlayed = true;
                stopFloorBeepTone();
                leadInPausedSec = preAudioSec;
                double rawTarget = Math.max(trimStartSec, trimStartSec + (effectiveSec - preAudioSec));
                MediaController mc = controller;
                if (!mediaLoaded || mc == null || mc.getMediaItemCount() == 0) {
                    if (active) {
                        ensureController(null, () -> {
                            if (destroyed || (!isPlaying && !playRequested)) return;
                            startPlaybackAt(rawTarget);
                        });
                    } else {
                        pendingRawSeekSec = rawTarget;
                        emitTime(effectiveSec, "paused");
                    }
                } else {
                    pendingRawSeekSec = -1.0;
                    mc.seekTo((long) (rawTarget * 1000.0));
                    if (active) {
                        playRequestedAtMs = System.currentTimeMillis();
                        int st = mc.getPlaybackState();
                        if (st == Player.STATE_IDLE || st == Player.STATE_ENDED) {
                            mc.prepare();
                        }
                        mc.setPlayWhenReady(true);
                        mc.play();
                        handler.removeCallbacks(tickRunnable);
                        handler.post(tickRunnable);
                    }
                    emitTime(effectiveSec, active ? "playing" : "paused");
                }
            }
            call.resolve();
        });
    }
}
