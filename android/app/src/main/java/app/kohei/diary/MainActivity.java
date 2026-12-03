package app.kohei.diary;

import android.os.Bundle;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusModePlugin.class);
        super.onCreate(savedInstanceState);
        int canvasColor = ContextCompat.getColor(this, R.color.canvas_color);
        getWindow().getDecorView().setBackgroundColor(canvasColor);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(canvasColor);
        }
    }
}
