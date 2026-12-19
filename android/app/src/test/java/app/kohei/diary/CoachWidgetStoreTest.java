package app.kohei.diary;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class CoachWidgetStoreTest {
    private Context context;

    @Before
    public void setUp() {
        context = ApplicationProvider.getApplicationContext();
        context.getSharedPreferences(CoachWidgetStore.PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .commit();
    }

    private static JSONObject makeTone(String bg, String ink, String soft, String accent, String border)
        throws Exception {
        JSONObject tone = new JSONObject();
        tone.put("bg", bg);
        tone.put("ink", ink);
        tone.put("soft", soft);
        tone.put("accent", accent);
        tone.put("border", border);
        return tone;
    }

    private static JSONObject makeTheme(String themeId, String mode, boolean isDark, boolean isMinimal)
        throws Exception {
        JSONObject theme = new JSONObject();
        theme.put("themeId", themeId);
        theme.put("resolvedMode", mode);
        theme.put("isDark", isDark);
        theme.put("isMinimal", isMinimal);
        theme.put("card", isDark ? "#1B1E26" : "#FBF8F2");
        theme.put("inset", isDark ? "#232733" : "#EFE9DD");
        theme.put("border", isDark ? "#2A2F3D" : "#E2D9C8");
        theme.put("textPrimary", isDark ? "#EDEBE6" : "#24201C");
        JSONObject tones = new JSONObject();
        tones.put("FX", makeTone(
            isDark ? "#1C3527" : "#C9EFD3",
            isDark ? "#7FD7A0" : "#17432A",
            isDark ? "#162A1E" : "#E6F8EB",
            isDark ? "#7FD7A0" : "#2B7148",
            isDark ? "#2D5940" : "#17432A"
        ));
        tones.put("NEUTRAL", makeTone("#EFE9DD", "#24201C", "#FBF8F2", "#24201C", "#E2D9C8"));
        theme.put("tones", tones);
        return theme;
    }

    private static JSONObject makeSnapshot(JSONObject theme) throws Exception {
        JSONObject snap = new JSONObject();
        snap.put("defaultGroupId", "g1");
        snap.put("theme", theme);

        JSONArray laneA = new JSONArray().put(
            new JSONObject().put("laneName", "A").put("kind", "APPARATUS").put("tone", "FX").put("title", "Floor")
        );
        JSONArray laneB = new JSONArray().put(
            new JSONObject().put("laneName", "B").put("kind", "APPARATUS").put("tone", "VT").put("title", "Vault")
        );
        JSONObject splitBlock = new JSONObject()
            .put("id", "b-split")
            .put("isSplit", true)
            .put("startTime", "17:00")
            .put("endTime", "17:45")
            .put("lanes", new JSONArray().put(laneA).put(laneB));

        JSONObject g1 = new JSONObject()
            .put("groupId", "g1")
            .put("groupName", "Senior A")
            .put("hasTrainingToday", true)
            .put("blocks", new JSONArray().put(splitBlock));
        JSONObject g2 = new JSONObject()
            .put("groupId", "g2")
            .put("groupName", "Junior B")
            .put("hasTrainingToday", true)
            .put("blocks", new JSONArray());
        JSONObject g3 = new JSONObject()
            .put("groupId", "g3")
            .put("groupName", "Rest Group")
            .put("hasTrainingToday", false)
            .put("blocks", new JSONArray());
        snap.put("groups", new JSONArray().put(g1).put(g2).put(g3));

        JSONObject queues = new JSONObject();
        queues.put("g1", new JSONArray()
            .put(new JSONObject().put("athleteId", "a1").put("title", "Anna Floor").put("relativePath", "audio/anna.mp3"))
            .put(new JSONObject().put("athleteId", "a2").put("title", "Bea Floor").put("relativePath", "audio/bea.mp3")));
        queues.put("g2", new JSONArray()
            .put(new JSONObject().put("athleteId", "b1").put("title", "Cara Floor").put("relativePath", "audio/cara.mp3")));
        queues.put("g3", new JSONArray());
        snap.put("groupQueues", queues);

        return snap;
    }

    @Test
    public void savesAndReadsSnapshotWithSplitLanesAndLightDarkMinimalThemes() throws Exception {
        // Light theme
        CoachWidgetStore.saveSnapshot(context, makeSnapshot(makeTheme("classic", "light", false, false)).toString());
        JSONObject read = CoachWidgetStore.getSnapshot(context);
        assertEquals(3, read.getJSONArray("groups").length());
        JSONObject splitBlock = read.getJSONArray("groups").getJSONObject(0).getJSONArray("blocks").getJSONObject(0);
        assertTrue(splitBlock.getBoolean("isSplit"));
        assertEquals(2, splitBlock.getJSONArray("lanes").length());
        assertEquals("A", splitBlock.getJSONArray("lanes").getJSONArray(0).getJSONObject(0).getString("laneName"));
        assertEquals("B", splitBlock.getJSONArray("lanes").getJSONArray(1).getJSONObject(0).getString("laneName"));

        JSONObject lightPalette = CoachWidgetStore.getThemePalette(context);
        assertEquals("light", lightPalette.getString("resolvedMode"));
        CoachWidgetStore.ToneColors lightFx = CoachWidgetStore.getToneColors(context, "FX");
        assertEquals(0xFFC9EFD3, lightFx.bg);
        assertEquals(0xFF17432A, lightFx.ink);
        assertEquals(0xFFE6F8EB, lightFx.soft);
        assertEquals(0xFF2B7148, lightFx.accent);

        // Dark theme
        CoachWidgetStore.saveSnapshot(context, makeSnapshot(makeTheme("classic", "dark", true, false)).toString());
        JSONObject darkPalette = CoachWidgetStore.getThemePalette(context);
        assertTrue(darkPalette.getBoolean("isDark"));
        CoachWidgetStore.ToneColors darkFx = CoachWidgetStore.getToneColors(context, "FX");
        assertEquals(0xFF1C3527, darkFx.bg);
        assertEquals(0xFF7FD7A0, darkFx.ink);
        assertEquals(0xFF162A1E, darkFx.soft);
        assertEquals(0xFF2D5940, darkFx.border);

        // Minimal theme flattens bg/soft to card and ink/accent to accent
        CoachWidgetStore.saveSnapshot(context, makeSnapshot(makeTheme("minimal", "light", false, true)).toString());
        JSONObject minimalPalette = CoachWidgetStore.getThemePalette(context);
        assertTrue(minimalPalette.getBoolean("isMinimal"));
        CoachWidgetStore.ToneColors minimalFx = CoachWidgetStore.getToneColors(context, "FX");
        assertEquals(0xFFFBF8F2, minimalFx.bg);
        assertEquals(0xFFFBF8F2, minimalFx.soft);
        assertEquals(0xFF2B7148, minimalFx.ink);
        assertEquals(0xFF2B7148, minimalFx.accent);
        assertEquals(0xFF17432A, minimalFx.border);
    }

    @Test
    public void cycleGroupCyclesActiveGroupsAndUpdatesActiveGroupQueue() throws Exception {
        CoachWidgetStore.saveSnapshot(context, makeSnapshot(makeTheme("classic", "light", false, false)).toString());

        assertEquals("g1", CoachWidgetStore.getSelectedGroupId(context));
        JSONArray g1Queue = CoachWidgetStore.getActiveGroupQueue(context);
        assertEquals(2, g1Queue.length());
        assertEquals("Anna Floor", g1Queue.getJSONObject(0).getString("title"));

        String second = CoachWidgetStore.cycleGroup(context);
        assertEquals("g2", second);
        assertEquals("g2", CoachWidgetStore.getSelectedGroupId(context));
        JSONArray g2Queue = CoachWidgetStore.getActiveGroupQueue(context);
        assertEquals(1, g2Queue.length());
        assertEquals("Cara Floor", g2Queue.getJSONObject(0).getString("title"));

        // g3 has hasTrainingToday=false so cycling wraps back to g1
        String wrapped = CoachWidgetStore.cycleGroup(context);
        assertEquals("g1", wrapped);
        assertEquals(2, CoachWidgetStore.getActiveGroupQueue(context).length());
    }

    @Test
    public void resolveAudioFileAcceptsValidAudioAndRejectsTraversalAndMissing() throws Exception {
        File audioDir = new File(context.getFilesDir(), "audio");
        assertTrue(audioDir.mkdirs() || audioDir.isDirectory());
        File valid = new File(audioDir, "routine.mp3");
        Files.write(valid.toPath(), "mp3data".getBytes(StandardCharsets.UTF_8));
        File escape = new File(context.getFilesDir(), "escape.mp3");
        Files.write(escape.toPath(), "secret".getBytes(StandardCharsets.UTF_8));

        File resolvedDirect = CoachWidgetStore.resolveAudioFile(context, "routine.mp3");
        assertNotNull(resolvedDirect);
        assertEquals(valid.getCanonicalPath(), resolvedDirect.getCanonicalPath());

        File resolvedPrefixed = CoachWidgetStore.resolveAudioFile(context, "audio/routine.mp3");
        assertNotNull(resolvedPrefixed);
        assertEquals(valid.getCanonicalPath(), resolvedPrefixed.getCanonicalPath());

        assertNull(CoachWidgetStore.resolveAudioFile(context, "../escape.mp3"));
        assertNull(CoachWidgetStore.resolveAudioFile(context, "audio/../escape.mp3"));
        assertNull(CoachWidgetStore.resolveAudioFile(context, "missing.mp3"));
        assertNull(CoachWidgetStore.resolveAudioFile(context, "..\\escape.mp3"));
        assertNull(CoachWidgetStore.resolveAudioFile(context, ""));
    }

    @Test
    public void timerControllerNextModeAndTimeMathHelpers() throws Exception {
        assertEquals("COUNTDOWN", CoachWidgetTimerController.nextMode("STOPWATCH"));
        assertEquals("TABATA", CoachWidgetTimerController.nextMode("COUNTDOWN"));
        assertEquals("STOPWATCH", CoachWidgetTimerController.nextMode("TABATA"));

        // Stopwatch elapsed math (running vs paused)
        JSONObject swRunning = new JSONObject()
            .put("mode", "STOPWATCH")
            .put("running", true)
            .put("swAccumMs", 5_000L)
            .put("swStartedAt", 10_000L);
        assertEquals(12_500L, CoachWidgetTimerController.computeStopwatchElapsedMs(swRunning, 17_500L));
        swRunning.put("running", false);
        assertEquals(5_000L, CoachWidgetTimerController.computeStopwatchElapsedMs(swRunning, 17_500L));

        // Countdown remaining math (running, expired clamp, paused)
        JSONObject cdRunning = new JSONObject()
            .put("mode", "COUNTDOWN")
            .put("running", true)
            .put("cdDurationMs", 60_000L)
            .put("cdRemainingMs", 45_000L)
            .put("cdEndAt", 50_000L);
        assertEquals(20_000L, CoachWidgetTimerController.computeCountdownRemainingMs(cdRunning, 30_000L));
        assertEquals(0L, CoachWidgetTimerController.computeCountdownRemainingMs(cdRunning, 60_000L));
        cdRunning.put("running", false);
        assertEquals(45_000L, CoachWidgetTimerController.computeCountdownRemainingMs(cdRunning, 30_000L));
    }

    @Test
    public void advanceTabataFollowsWorkRestNextRoundWorkDone() throws Exception {
        JSONObject tabata = new JSONObject()
            .put("mode", "TABATA")
            .put("running", true)
            .put("tabataWorkSec", 20)
            .put("tabataRestSec", 10)
            .put("tabataRounds", 2)
            .put("tabataPhase", "WORK")
            .put("tabataRound", 1)
            .put("tabataRemainingMs", 20_000L)
            .put("tabataEndAt", 120_000L);

        // Round 1 WORK -> Round 1 REST
        JSONObject rest1 = CoachWidgetTimerController.advanceTabata(tabata, 120_000L);
        assertEquals("REST", rest1.getString("tabataPhase"));
        assertEquals(1, rest1.getInt("tabataRound"));
        assertTrue(rest1.getBoolean("running"));
        assertEquals(10_000L, rest1.getLong("tabataRemainingMs"));
        assertEquals(130_000L, rest1.getLong("tabataEndAt"));
        assertEquals(6_000L, CoachWidgetTimerController.computeTabataRemainingMs(rest1, 124_000L));

        // Round 1 REST -> Round 2 WORK
        JSONObject work2 = CoachWidgetTimerController.advanceTabata(rest1, 130_000L);
        assertEquals("WORK", work2.getString("tabataPhase"));
        assertEquals(2, work2.getInt("tabataRound"));
        assertTrue(work2.getBoolean("running"));
        assertEquals(20_000L, work2.getLong("tabataRemainingMs"));
        assertEquals(150_000L, work2.getLong("tabataEndAt"));

        // Final Round 2 WORK -> DONE
        JSONObject done = CoachWidgetTimerController.advanceTabata(work2, 150_000L);
        assertEquals("DONE", done.getString("tabataPhase"));
        assertFalse(done.getBoolean("running"));
        assertEquals(0L, done.getLong("tabataRemainingMs"));
        assertTrue(done.isNull("tabataEndAt"));
    }

    @Test
    public void takeDirtyTimerStateReturnsOnceAndClearsFlag() throws Exception {
        assertNull(CoachWidgetStore.takeDirtyTimerState(context));
        assertFalse(CoachWidgetStore.isTimerDirty(context));

        JSONObject timer = CoachWidgetStore.createDefaultTimerState(1000L)
            .put("mode", "COUNTDOWN")
            .put("cdRemainingMs", 30_000L)
            .put("updatedAt", 5000L);

        CoachWidgetStore.saveTimerState(context, timer, false);
        assertFalse(CoachWidgetStore.isTimerDirty(context));
        assertNull(CoachWidgetStore.takeDirtyTimerState(context));

        CoachWidgetStore.saveTimerState(context, timer, true);
        assertTrue(CoachWidgetStore.isTimerDirty(context));

        JSONObject taken = CoachWidgetStore.takeDirtyTimerState(context);
        assertNotNull(taken);
        assertEquals("COUNTDOWN", taken.getString("mode"));
        assertEquals(30_000L, taken.getLong("cdRemainingMs"));
        assertEquals(5000L, taken.getLong("updatedAt"));

        assertFalse(CoachWidgetStore.isTimerDirty(context));
        assertNull(CoachWidgetStore.takeDirtyTimerState(context));
    }
}
