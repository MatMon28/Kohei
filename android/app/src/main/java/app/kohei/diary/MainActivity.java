package app.kohei.diary;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.List;
import java.util.function.Consumer;

public class MainActivity extends BridgeActivity {
    /** Fixed key: after process death Android hands an undelivered picker result to the launcher registered under it. */
    private static final String EXPORT_PICKER_KEY = "kohei-export-picker";
    private ActivityResultLauncher<Intent> exportPicker;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusModePlugin.class);
        registerPlugin(HapticsPlugin.class);
        registerPlugin(ExportPlugin.class);
        registerPlugin(MusicImportPlugin.class);
        registerPlugin(PlanImportPlugin.class);
        registerPlugin(MusicPlayerPlugin.class);
        registerPlugin(CoachWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        Intent launchIntent = getIntent();
        if (launchIntent != null && (launchIntent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
            PlanImportPlugin.stageIncomingIntent(getApplicationContext(), launchIntent, getBridge());
            MusicImportPlugin.stageIncomingIntent(getApplicationContext(), launchIntent, getBridge());
        }
        int canvasColor = ContextCompat.getColor(this, R.color.canvas_color);
        getWindow().getDecorView().setBackgroundColor(canvasColor);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(canvasColor);
        }
        exportPicker = getActivityResultRegistry().register(
            EXPORT_PICKER_KEY, this, new ActivityResultContracts.StartActivityForResult(), this::onExportPicked);
        ExportStore.IO.execute(() -> {
            try {
                List<ExportStore.Outcome> outcomes = new ExportStore(getApplicationContext()).recover();
                for (ExportStore.Outcome outcome : outcomes) {
                    ExportPlugin.deliver(getApplicationContext(), getBridge(), outcome);
                }
            } catch (RuntimeException error) {
                Log.e(ExportStore.TAG, "recovery failed", error);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        PlanImportPlugin.stageIncomingIntent(getApplicationContext(), intent, getBridge());
        MusicImportPlugin.stageIncomingIntent(getApplicationContext(), intent, getBridge());
    }

    /** Opens the system "save as" picker (any thread). `onError` runs when it cannot be launched. */
    void launchExportPicker(Intent intent, Consumer<RuntimeException> onError) {
        runOnUiThread(() -> {
            try {
                exportPicker.launch(intent);
            } catch (RuntimeException error) {
                onError.accept(error);
            }
        });
    }

    private void onExportPicked(ActivityResult result) {
        final ExportStore store = new ExportStore(getApplicationContext());
        final String id = store.takeInflight();
        final Uri target = result.getData() != null ? result.getData().getData() : null;
        if (id == null) {
            Log.w(ExportStore.TAG, "picker result without a pending export (target=" + target + ")");
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            ExportPlugin.deliver(getApplicationContext(), getBridge(), store.cancelled(id));
            return;
        }
        ExportStore.IO.execute(() ->
            ExportPlugin.deliver(getApplicationContext(), getBridge(), store.complete(id, target)));
    }
}
