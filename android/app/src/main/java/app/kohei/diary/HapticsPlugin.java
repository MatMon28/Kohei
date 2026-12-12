package app.kohei.diary;

import android.app.Activity;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Native Android haptic feedback bridge (`KoheiHaptics`).
 * Uses View.performHapticFeedback so tactile feedback works reliably inside WebView
 * without requiring Web Audio or flaky navigator.vibrate behavior.
 */
@CapacitorPlugin(name = "KoheiHaptics")
public class HapticsPlugin extends Plugin {
    @PluginMethod
    public void impact(PluginCall call) {
        final String pattern = call.getString("pattern", "light");
        final int constant = resolveConstant(pattern);
        final Activity activity = getActivity();
        final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (activity != null && webView != null) {
            activity.runOnUiThread(() -> {
                webView.setHapticFeedbackEnabled(true);
                webView.performHapticFeedback(constant);
            });
        }
        call.resolve();
    }

    private static int resolveConstant(String pattern) {
        if ("success".equals(pattern)) {
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? HapticFeedbackConstants.CONFIRM
                : HapticFeedbackConstants.CONTEXT_CLICK;
        }
        if ("warning".equals(pattern)) {
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? HapticFeedbackConstants.REJECT
                : HapticFeedbackConstants.LONG_PRESS;
        }
        if ("medium".equals(pattern)) {
            return HapticFeedbackConstants.CONTEXT_CLICK;
        }
        return HapticFeedbackConstants.CLOCK_TICK;
    }
}
