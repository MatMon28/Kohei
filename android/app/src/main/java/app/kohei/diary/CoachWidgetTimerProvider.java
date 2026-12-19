package app.kohei.diary;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class CoachWidgetTimerProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        CoachWidgetRenderer.renderTimer(context, appWidgetIds);
        CoachWidgetActionReceiver.scheduleNextBoundary(context);
    }

    @Override
    public void onEnabled(Context context) {
        CoachWidgetActionReceiver.scheduleNextBoundary(context);
    }
}
