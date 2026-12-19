package app.kohei.diary;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "KoheiCoachWidget")
public class CoachWidgetPlugin extends Plugin {
    @PluginMethod
    public void syncSnapshot(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Missing context");
            return;
        }
        JSObject snapshot = call.getObject("snapshot");
        if (snapshot == null) {
            call.reject("Missing snapshot");
            return;
        }
        String json = snapshot.toString();
        if (json.length() > CoachWidgetStore.MAX_SNAPSHOT_CHARS) {
            call.reject("Snapshot exceeds maximum size");
            return;
        }
        CoachWidgetStore.saveSnapshot(ctx, json);
        CoachWidgetTimerController.notifyWidgetsUpdated(ctx);
        call.resolve();
    }

    @PluginMethod
    public void pullPendingTimerState(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Missing context");
            return;
        }
        JSONObject dirty = CoachWidgetStore.takeDirtyTimerState(ctx);
        JSObject ret = new JSObject();
        if (dirty != null) {
            try {
                ret.put("timer", JSObject.fromJSONObject(dirty));
            } catch (JSONException e) {
                ret.put("timer", JSONObject.NULL);
            }
        } else {
            ret.put("timer", JSONObject.NULL);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyPlaybackState(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Missing context");
            return;
        }
        boolean playing = call.getBoolean("playing", false);
        String title = call.getString("title", "");
        String targetLabel = call.getString("targetLabel", "");
        String groupId = call.getString("groupId", "");
        String assignmentId = call.getString("assignmentId", "");
        double positionSec = call.getDouble("positionSec", 0.0);
        double durationSec = call.getDouble("durationSec", 0.0);

        CoachWidgetStore.setMusicState(
            ctx,
            playing,
            title,
            targetLabel,
            groupId,
            assignmentId,
            positionSec,
            durationSec
        );
        CoachWidgetTimerController.notifyWidgetsUpdated(ctx);
        call.resolve();
    }
}
