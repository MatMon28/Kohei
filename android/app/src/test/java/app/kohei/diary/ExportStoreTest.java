package app.kohei.diary;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.net.Uri;
import androidx.test.core.app.ApplicationProvider;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.List;
import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class ExportStoreTest {
    @Rule public TemporaryFolder temp = new TemporaryFolder();
    private Context context;
    private ExportStore store;

    private static byte[] payload(int size) {
        StringBuilder text = new StringBuilder("{\"format\":\"kohei-backup\",\"x\":\"");
        while (text.length() < size - 2) text.append("kohei");
        return text.substring(0, size - 2).concat("\"}").getBytes(StandardCharsets.UTF_8);
    }

    @Before
    public void setUp() throws Exception {
        context = ApplicationProvider.getApplicationContext();
        StubDocumentsProvider.reset(temp.newFolder("documents"));
        Robolectric.setupContentProvider(StubDocumentsProvider.class, StubDocumentsProvider.AUTHORITY);
        ExportStore.clock = System::currentTimeMillis;
        store = new ExportStore(context);
    }

    @After
    public void tearDown() {
        ExportStore.clock = System::currentTimeMillis;
    }

    @Test
    public void bytesAreStagedInFilesDirNotCacheDir() throws Exception {
        ExportStore.Pending pending = store.stage("json", "backup.json", payload(2048));
        assertTrue(pending.path.startsWith(context.getFilesDir().getAbsolutePath()));
        assertFalse(pending.path.startsWith(context.getCacheDir().getAbsolutePath()));
        assertEquals(2048, new File(pending.path).length());
        ExportStore.Pending again = new ExportStore(context).load(pending.id);
        assertNotNull(again);
        assertEquals(pending.path, again.path);
        assertEquals("backup.json", again.filename);
    }

    @Test
    public void emptyAndUnknownPayloadsAreRefusedBeforeAnyPickerExists() {
        try {
            store.stage("json", "a.json", new byte[0]);
            throw new AssertionError("empty accepted");
        } catch (java.io.IOException expected) { /* ok */ }
        try {
            store.stage("exe", "a.exe", payload(10));
            throw new AssertionError("kind accepted");
        } catch (java.io.IOException expected) { /* ok */ }
        assertTrue(store.allPending().isEmpty());
    }

    @Test
    public void successWritesEveryByteInOneOpenAndReportsTheCount() throws Exception {
        byte[] data = payload(300_000);
        ExportStore.Pending pending = store.stage("json", "backup.json", data);
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(ExportStore.Outcome.SAVED, outcome.status);
        assertEquals(data.length, outcome.bytes);
        assertArrayEquals(data, Files.readAllBytes(StubDocumentsProvider.fileOf(target).toPath()));
        assertEquals(Arrays.asList("wt", "r"), StubDocumentsProvider.openModes);
        assertNull(store.load(pending.id));
        assertFalse(new File(pending.path).exists());
    }

    @Test
    public void firstOpenFailsThenDeleteAndRecreateSucceeds() throws Exception {
        byte[] data = payload(20_000);
        StubDocumentsProvider.failOpens = 2;
        ExportStore.Pending first = store.stage("json", "backup.json", data);
        Uri broken = StubDocumentsProvider.createEmptyDocument("backup.json");

        ExportStore.Outcome failed = store.complete(first.id, broken);

        assertEquals(ExportStore.Outcome.FAILED, failed.status);
        assertTrue(failed.detail, failed.detail.contains("mode=wt FileNotFoundException: simulated provider failure"));
        assertTrue(failed.detail, failed.detail.contains("provider=" + StubDocumentsProvider.AUTHORITY));
        assertTrue(failed.detail, failed.detail.contains("[the empty document was removed]"));
        assertEquals(1, StubDocumentsProvider.deleted.size());
        assertNull(StubDocumentsProvider.fileOf(broken));
        assertEquals(Arrays.asList("wt", "w"), StubDocumentsProvider.openModes);
        assertNull(store.load(first.id));

        ExportStore.Pending second = store.stage("json", "backup.json", data);
        Uri fresh = StubDocumentsProvider.createEmptyDocument("backup (1).json");
        ExportStore.Outcome saved = store.complete(second.id, fresh);

        assertEquals(ExportStore.Outcome.SAVED, saved.status);
        assertEquals(data.length, saved.bytes);
        assertEquals(data.length, StubDocumentsProvider.fileOf(fresh).length());
    }

    @Test
    public void deleteBeingDeniedIsSaidSoAndRetriedOnNextStart() throws Exception {
        StubDocumentsProvider.failOpens = 2;
        StubDocumentsProvider.denyDelete = true;
        ExportStore.Pending pending = store.stage("xlsx", "data.xlsx", payload(5000));
        Uri target = StubDocumentsProvider.createEmptyDocument("data.xlsx");

        ExportStore.Outcome failed = store.complete(pending.id, target);

        assertEquals(ExportStore.Outcome.FAILED, failed.status);
        assertTrue(failed.detail, failed.detail.contains("could not be removed: delete it manually"));
        assertNotNull(StubDocumentsProvider.fileOf(target));

        StubDocumentsProvider.denyDelete = false;
        new ExportStore(context).recover();
        assertNull(StubDocumentsProvider.fileOf(target));
    }

    @Test
    public void staleZeroSizeColumnOfAMediaStoreProviderIsNotProofOfAFailure() throws Exception {
        StubDocumentsProvider.reportedSize = 0;
        byte[] data = payload(4096);
        ExportStore.Pending pending = store.stage("xlsx", "data.xlsx", data);
        Uri target = StubDocumentsProvider.createEmptyDocument("data.xlsx");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(outcome.detail, ExportStore.Outcome.SAVED, outcome.status);
        assertEquals(data.length, outcome.bytes);
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
        assertArrayEquals(data, Files.readAllBytes(StubDocumentsProvider.fileOf(target).toPath()));
        assertNull(store.load(pending.id));
        assertFalse(new File(pending.path).exists());
    }

    @Test
    public void providerThatServesOnlyHalfTheBytesFailsButKeepsTheDocumentAndTheStagedFile() throws Exception {
        StubDocumentsProvider.reportedSize = 0;
        StubDocumentsProvider.serveOnlyFirst = 2048;
        byte[] data = payload(4096);
        ExportStore.Pending pending = store.stage("json", "backup.json", data);
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(ExportStore.Outcome.FAILED, outcome.status);
        assertTrue(outcome.detail, outcome.detail.contains("the document holds 2048 of 4096 bytes"));
        assertTrue(outcome.detail, outcome.detail.contains("[the document was left in place"));
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
        assertNotNull(StubDocumentsProvider.fileOf(target));
        assertTrue(new File(pending.path).isFile());
        ExportStore.Pending kept = store.load(pending.id);
        assertNotNull(kept);
        assertNull(kept.target);

        StubDocumentsProvider.openModes.clear();
        assertTrue(new ExportStore(context).recover().isEmpty());
        assertTrue(StubDocumentsProvider.openModes.isEmpty());
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
        assertTrue(new File(pending.path).isFile());
    }

    @Test
    public void aNonEmptyDocumentIsNeverDeletedWhenTheOpenFails() throws Exception {
        ExportStore.Pending pending = store.stage("json", "backup.json", payload(4096));
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");
        Files.write(StubDocumentsProvider.fileOf(target).toPath(), new byte[100]);
        StubDocumentsProvider.failModes.add("wt");
        StubDocumentsProvider.failModes.add("w");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(ExportStore.Outcome.FAILED, outcome.status);
        assertTrue(outcome.detail, outcome.detail.contains("[the document was left in place: it is not empty]"));
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
        assertNotNull(StubDocumentsProvider.fileOf(target));
    }

    @Test
    public void whenWtIsRefusedTheWModeIsUsedAndTheExportIsSaved() throws Exception {
        StubDocumentsProvider.failModes.add("wt");
        byte[] data = payload(30_000);
        ExportStore.Pending pending = store.stage("json", "backup.json", data);
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(outcome.detail, ExportStore.Outcome.SAVED, outcome.status);
        assertEquals(data.length, outcome.bytes);
        assertEquals(Arrays.asList("wt", "w", "r"), StubDocumentsProvider.openModes);
        assertArrayEquals(data, Files.readAllBytes(StubDocumentsProvider.fileOf(target).toPath()));
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
    }

    @Test
    public void aDocumentThatCannotBeReadBackIsAcceptedButNeverFallsBackToTheSizeColumn() throws Exception {
        StubDocumentsProvider.failModes.add("r");
        StubDocumentsProvider.reportedSize = 0;
        byte[] data = payload(4096);
        ExportStore.Pending pending = store.stage("json", "backup.json", data);
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");

        ExportStore.Outcome outcome = store.complete(pending.id, target);

        assertEquals(outcome.detail, ExportStore.Outcome.SAVED, outcome.status);
        assertEquals(data.length, outcome.bytes);
        assertTrue(StubDocumentsProvider.deleted.isEmpty());
    }

    @Test
    public void processDeathBetweenPickerAndWriteIsFinishedOnNextStart() throws Exception {
        byte[] data = payload(50_000);
        ExportStore.Pending pending = store.stage("json", "backup.json", data);
        store.beginPicker(pending.id);
        Uri target = StubDocumentsProvider.createEmptyDocument("backup.json");
        assertTrue(store.markTarget(pending.id, target));

        List<ExportStore.Outcome> outcomes = new ExportStore(context).recover();

        assertEquals(1, outcomes.size());
        assertEquals(ExportStore.Outcome.SAVED, outcomes.get(0).status);
        assertEquals(data.length, outcomes.get(0).bytes);
        assertEquals(data.length, StubDocumentsProvider.fileOf(target).length());
        assertTrue(store.allPending().isEmpty());
    }

    @Test
    public void anOpenPickerIsKeptUntilItIsStaleThenDropped() throws Exception {
        ExportStore.Pending pending = store.stage("json", "backup.json", payload(1000));
        new ExportStore(context).recover();
        assertNotNull(store.load(pending.id));
        assertTrue(new File(pending.path).isFile());

        long later = System.currentTimeMillis() + ExportStore.STALE_MS + 1000;
        ExportStore.clock = () -> later;
        new ExportStore(context).recover();
        assertNull(store.load(pending.id));
        assertFalse(new File(pending.path).exists());
    }

    @Test
    public void cancelRemovesTheStagedBytes() throws Exception {
        ExportStore.Pending pending = store.stage("json", "backup.json", payload(1000));
        ExportStore.Outcome outcome = store.cancelled(pending.id);
        assertEquals(ExportStore.Outcome.CANCELLED, outcome.status);
        assertNull(store.load(pending.id));
        assertFalse(new File(pending.path).exists());
    }

    @Test
    public void lastExportOutcomesAreReadOnce() {
        store.addLast(new ExportStore.Outcome("id-1", ExportStore.Outcome.SAVED, "backup.json", 12_700, null));
        assertEquals(1, new ExportStore(context).takeLast().length());
        assertEquals(0, new ExportStore(context).takeLast().length());
    }
}
