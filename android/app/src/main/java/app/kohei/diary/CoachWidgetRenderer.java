package app.kohei.diary;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.os.Build;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class CoachWidgetRenderer {
    static final int REQ_CYCLE_GROUP = 5001;
    static final int REQ_MUSIC_PLAY_PAUSE = 5002;
    static final int REQ_MUSIC_NEXT = 5003;
    static final int REQ_MUSIC_PREV = 5004;
    static final int REQ_MUSIC_CLOSE = 5005;
    static final int REQ_TIMER_CYCLE_MODE = 5010;
    static final int REQ_TIMER_CYCLE_PRESET = 5011;
    static final int REQ_TIMER_TOGGLE = 5012;
    static final int REQ_TIMER_RESET = 5013;
    static final int REQ_TIMER_SKIP = 5014;
    static final int REQ_POPUP_NOW = 5020;
    static final int REQ_POPUP_NEXT = 5021;
    static final int REQ_POPUP_SPLIT = 5022;
    static final int REQ_POPUP_SPLIT_A = 5023;
    static final int REQ_POPUP_SPLIT_B = 5024;

    private static final int DEFAULT_TILE_W_PX = 420;
    private static final int DEFAULT_TILE_H_PX = 160;
    private static final int DEFAULT_HALF_TILE_W_PX = 210;
    private static final int DEFAULT_STRIP_W_PX = 420;
    private static final int DEFAULT_STRIP_H_PX = 84;
    private static final int DEFAULT_ROOT_W_PX = 440;
    private static final int DEFAULT_ROOT_H_PX = 128;

    private CoachWidgetRenderer() {}

    static final class ResolvedBlocks {
        final JSONObject group;
        final JSONObject nowBlock;
        final JSONObject nextBlock;
        final boolean nowShowsNextBadge;
        final boolean isRestDay;
        final JSONObject nextFutureBlock;

        ResolvedBlocks(
            JSONObject group,
            JSONObject nowBlock,
            JSONObject nextBlock,
            boolean nowShowsNextBadge,
            boolean isRestDay,
            JSONObject nextFutureBlock
        ) {
            this.group = group;
            this.nowBlock = nowBlock;
            this.nextBlock = nextBlock;
            this.nowShowsNextBadge = nowShowsNextBadge;
            this.isRestDay = isRestDay;
            this.nextFutureBlock = nextFutureBlock;
        }
    }

    public static Bitmap renderRoundedRect(
        Context context,
        int widthPx,
        int heightPx,
        float radiusDp,
        int fillColor,
        int borderColor,
        float borderWidthDp
    ) {
        JSONObject palette = CoachWidgetStore.getThemePalette(context);
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float effectiveBorderDp = isPop && borderWidthDp > 0f && borderWidthDp < 2f ? 2f : borderWidthDp;
        return renderShape(context, widthPx, heightPx, radiusDp, fillColor, borderColor, effectiveBorderDp, isAngular);
    }

    static Bitmap renderShape(
        Context context,
        int widthPx,
        int heightPx,
        float radiusDp,
        int fillColor,
        int borderColor,
        float borderWidthDp,
        boolean isAngular
    ) {
        int safeW = Math.max(2, widthPx);
        int safeH = Math.max(2, heightPx);
        float density = resolveDensity(context);
        float radiusPx = Math.max(0f, radiusDp * density);
        float strokePx = Math.max(0f, borderWidthDp * density);
        float halfStroke = strokePx / 2f;

        Bitmap bitmap = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        RectF rect = new RectF(halfStroke, halfStroke, safeW - halfStroke, safeH - halfStroke);

        Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        fillPaint.setStyle(Paint.Style.FILL);
        fillPaint.setColor(fillColor);

        Paint strokePaint = null;
        if (strokePx > 0f && Color.alpha(borderColor) > 0) {
            strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            strokePaint.setStyle(Paint.Style.STROKE);
            strokePaint.setStrokeWidth(strokePx);
            strokePaint.setColor(borderColor);
        }

        if (isAngular) {
            Path path = buildChamferPath(rect, radiusPx);
            canvas.drawPath(path, fillPaint);
            if (strokePaint != null) {
                canvas.drawPath(path, strokePaint);
            }
        } else {
            float maxR = Math.min(rect.width(), rect.height()) * 0.5f;
            float clampedR = Math.min(radiusPx, maxR);
            canvas.drawRoundRect(rect, clampedR, clampedR, fillPaint);
            if (strokePaint != null) {
                canvas.drawRoundRect(rect, clampedR, clampedR, strokePaint);
            }
        }
        return bitmap;
    }

    private static Path buildChamferPath(RectF rect, float radiusPx) {
        Path path = new Path();
        float maxChamfer = Math.min(rect.width(), rect.height()) * 0.2f;
        float c = radiusPx <= 0f ? 0f : Math.min(radiusPx * 0.45f, maxChamfer);
        if (c <= 0.5f) {
            path.moveTo(rect.left, rect.top);
            path.lineTo(rect.right, rect.top);
            path.lineTo(rect.right, rect.bottom);
            path.lineTo(rect.left, rect.bottom);
            path.close();
            return path;
        }
        path.moveTo(rect.left + c, rect.top);
        path.lineTo(rect.right - c, rect.top);
        path.lineTo(rect.right, rect.top + c);
        path.lineTo(rect.right, rect.bottom - c);
        path.lineTo(rect.right - c, rect.bottom);
        path.lineTo(rect.left + c, rect.bottom);
        path.lineTo(rect.left, rect.bottom - c);
        path.lineTo(rect.left, rect.top + c);
        path.close();
        return path;
    }

    private static float resolveDensity(Context context) {
        if (context != null && context.getResources() != null) {
            DisplayMetrics dm = context.getResources().getDisplayMetrics();
            if (dm != null && dm.density > 0f) {
                return dm.density;
            }
        }
        return 2.0f;
    }

    public static int iconResForKey(String iconKey) {
        if (iconKey == null) return R.drawable.ic_widget_prep;
        switch (iconKey.trim().toUpperCase(Locale.ROOT)) {
            case "FX":
                return R.drawable.ic_widget_fx;
            case "PH":
                return R.drawable.ic_widget_ph;
            case "SR":
                return R.drawable.ic_widget_sr;
            case "VT":
                return R.drawable.ic_widget_vt;
            case "PB":
                return R.drawable.ic_widget_pb;
            case "HB":
                return R.drawable.ic_widget_hb;
            case "UB":
                return R.drawable.ic_widget_ub;
            case "SB":
                return R.drawable.ic_widget_sb;
            case "BB":
                return R.drawable.ic_widget_bb;
            case "MT":
                return R.drawable.ic_widget_mt;
            case "CALENDAR":
            case "REST":
                return R.drawable.ic_widget_calendar;
            case "PREP":
            case "COND":
            case "DAILY":
            default:
                return R.drawable.ic_widget_prep;
        }
    }

    public static void renderAll(Context context) {
        if (context == null) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;

        renderMusic(context, mgr.getAppWidgetIds(new ComponentName(context, CoachWidgetMusicProvider.class)));
        renderTimer(context, mgr.getAppWidgetIds(new ComponentName(context, CoachWidgetTimerProvider.class)));
        renderHalf(context, mgr.getAppWidgetIds(new ComponentName(context, CoachWidgetHalfProvider.class)));
        renderNowNext(context, mgr.getAppWidgetIds(new ComponentName(context, CoachWidgetNowNextProvider.class)));
    }

    public static void renderMusic(Context context, int[] appWidgetIds) {
        if (context == null || appWidgetIds == null || appWidgetIds.length == 0) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        JSONObject palette = CoachWidgetStore.getThemePalette(context);
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        ResolvedBlocks resolved = resolveBlocks(group, currentMinuteOfDay());

        for (int id : appWidgetIds) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_coach_music);
            bindBlockSection(context, rv, palette, resolved);
            bindMusicStrip(context, rv, palette, group, false);
            mgr.updateAppWidget(id, rv);
        }
    }

    public static void renderTimer(Context context, int[] appWidgetIds) {
        if (context == null || appWidgetIds == null || appWidgetIds.length == 0) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        JSONObject palette = CoachWidgetStore.getThemePalette(context);
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        ResolvedBlocks resolved = resolveBlocks(group, currentMinuteOfDay());
        JSONObject timer = CoachWidgetStore.getTimerState(context);

        for (int id : appWidgetIds) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_coach_timer);
            bindBlockSection(context, rv, palette, resolved);
            bindTimerStrip(context, rv, palette, timer, false);
            mgr.updateAppWidget(id, rv);
        }
    }

    public static void renderHalf(Context context, int[] appWidgetIds) {
        if (context == null || appWidgetIds == null || appWidgetIds.length == 0) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        JSONObject palette = CoachWidgetStore.getThemePalette(context);
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        ResolvedBlocks resolved = resolveBlocks(group, currentMinuteOfDay());
        JSONObject timer = CoachWidgetStore.getTimerState(context);

        for (int id : appWidgetIds) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_coach_half);
            bindBlockSection(context, rv, palette, resolved);
            bindTimerStrip(context, rv, palette, timer, true);
            bindMusicStrip(context, rv, palette, group, true);
            mgr.updateAppWidget(id, rv);
        }
    }

    public static void renderNowNext(Context context, int[] appWidgetIds) {
        if (context == null || appWidgetIds == null || appWidgetIds.length == 0) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        JSONObject palette = CoachWidgetStore.getThemePalette(context);
        JSONObject group = CoachWidgetStore.getDisplayGroup(context);
        ResolvedBlocks resolved = resolveBlocks(group, currentMinuteOfDay());

        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float cardRadiusDp = isAngular ? 0f : (float) palette.optDouble("cardRadiusDp", 24.0);
        float innerRadiusDp = isAngular ? 0f : (float) palette.optDouble("innerRadiusDp", 16.0);
        float borderWidthDp = resolveEffectiveBorderWidth(palette, isPop);

        int outerBg = CoachWidgetStore.parseColorSafe(palette.optString("outerBgArgb"), 0x2EFBF8F2);
        int outerBorder = CoachWidgetStore.parseColorSafe(palette.optString("outerBorderArgb"), 0x1A24201C);
        String groupName = group != null ? group.optString("groupName", "") : "";

        for (int id : appWidgetIds) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_coach_now_next);
            rv.setImageViewBitmap(
                R.id.w_root_bg,
                renderShape(context, DEFAULT_ROOT_W_PX, DEFAULT_ROOT_H_PX, cardRadiusDp, outerBg, outerBorder, 1f, isAngular)
            );

            // Left tile: NOW (or Rest day)
            if (resolved.nowBlock != null) {
                String toneKey = resolvePrimaryTone(resolved.nowBlock);
                CoachWidgetStore.ToneColors tone = CoachWidgetStore.getToneColors(palette, toneKey);
                applyTileBackground(context, rv, R.id.w_now_bg, DEFAULT_HALF_TILE_W_PX, DEFAULT_ROOT_H_PX, innerRadiusDp, tone, borderWidthDp, isAngular);
                rv.setTextViewText(
                    R.id.w_now_badge,
                    context.getString(resolved.nowShowsNextBadge ? R.string.widget_badge_next : R.string.widget_badge_now)
                );
                rv.setTextColor(R.id.w_now_badge, withAlpha(tone.ink, 0.78f));
                rv.setTextViewText(R.id.w_now_group, groupName);
                rv.setTextColor(R.id.w_now_group, withAlpha(tone.ink, 0.6f));
                rv.setTextViewText(R.id.w_now_dur, formatDuration(resolved.nowBlock.optInt("minutes", 0)));
                rv.setTextColor(R.id.w_now_dur, withAlpha(tone.ink, 0.65f));
                rv.setTextViewText(R.id.w_now_time, formatBlockTime(resolved.nowBlock));
                rv.setTextColor(R.id.w_now_time, tone.ink);

                JSONArray lanes = resolved.nowBlock.optJSONArray("lanes");
                if (resolved.nowBlock.optBoolean("isSplit", false) && lanes != null && lanes.length() >= 2) {
                    JSONObject laneA = lanes.optJSONObject(0);
                    JSONObject laneB = lanes.optJSONObject(1);
                    String iconA = laneA != null ? laneA.optString("iconKey", "FX") : resolved.nowBlock.optString("iconKey", "FX");
                    String iconB = laneB != null ? laneB.optString("iconKey", "VT") : "VT";
                    rv.setImageViewResource(R.id.w_now_icon, iconResForKey(iconA));
                    rv.setInt(R.id.w_now_icon, "setColorFilter", tone.accent);
                    rv.setViewVisibility(R.id.w_now_icon_b, View.VISIBLE);
                    rv.setImageViewResource(R.id.w_now_icon_b, iconResForKey(iconB));
                    CoachWidgetStore.ToneColors toneB = CoachWidgetStore.getToneColors(palette, laneB != null ? laneB.optString("tone", toneKey) : toneKey);
                    rv.setInt(R.id.w_now_icon_b, "setColorFilter", toneB.accent);
                } else {
                    rv.setImageViewResource(R.id.w_now_icon, iconResForKey(resolved.nowBlock.optString("iconKey", "PREP")));
                    rv.setInt(R.id.w_now_icon, "setColorFilter", tone.accent);
                    rv.setViewVisibility(R.id.w_now_icon_b, View.GONE);
                }
            } else {
                CoachWidgetStore.ToneColors neutral = CoachWidgetStore.getToneColors(palette, "NEUTRAL");
                applyTileBackground(context, rv, R.id.w_now_bg, DEFAULT_HALF_TILE_W_PX, DEFAULT_ROOT_H_PX, innerRadiusDp, neutral, borderWidthDp, isAngular);
                rv.setTextViewText(R.id.w_now_badge, context.getString(R.string.widget_badge_now));
                rv.setTextColor(R.id.w_now_badge, withAlpha(neutral.ink, 0.72f));
                rv.setTextViewText(R.id.w_now_group, groupName);
                rv.setTextColor(R.id.w_now_group, withAlpha(neutral.ink, 0.56f));
                rv.setTextViewText(R.id.w_now_dur, "");
                rv.setImageViewResource(R.id.w_now_icon, R.drawable.ic_widget_calendar);
                rv.setInt(R.id.w_now_icon, "setColorFilter", neutral.accent);
                rv.setViewVisibility(R.id.w_now_icon_b, View.GONE);
                rv.setTextViewText(R.id.w_now_time, context.getString(R.string.widget_rest_day));
                rv.setTextColor(R.id.w_now_time, neutral.ink);
            }

            // Right tile: NEXT (or nextFutureBlock)
            JSONObject rightBlock = resolved.nextBlock != null ? resolved.nextBlock : resolved.nextFutureBlock;
            if (rightBlock != null) {
                String toneKey = resolvePrimaryTone(rightBlock);
                CoachWidgetStore.ToneColors tone = CoachWidgetStore.getToneColors(palette, toneKey);
                applyTileBackground(context, rv, R.id.w_next_bg, DEFAULT_HALF_TILE_W_PX, DEFAULT_ROOT_H_PX, innerRadiusDp, tone, borderWidthDp, isAngular);
                String dayLabel = rightBlock.optString("dayLabel", "");
                rv.setTextViewText(R.id.w_next_badge, context.getString(R.string.widget_badge_next));
                rv.setTextColor(R.id.w_next_badge, withAlpha(tone.ink, 0.78f));
                rv.setTextViewText(R.id.w_next_group, !dayLabel.isEmpty() ? dayLabel : groupName);
                rv.setTextColor(R.id.w_next_group, withAlpha(tone.ink, 0.6f));
                rv.setTextViewText(R.id.w_next_dur, formatDuration(rightBlock.optInt("minutes", 0)));
                rv.setTextColor(R.id.w_next_dur, withAlpha(tone.ink, 0.65f));
                rv.setImageViewResource(R.id.w_next_icon, iconResForKey(rightBlock.optString("iconKey", "PREP")));
                rv.setInt(R.id.w_next_icon, "setColorFilter", tone.accent);
                rv.setTextViewText(R.id.w_next_time, formatBlockTime(rightBlock));
                rv.setTextColor(R.id.w_next_time, tone.ink);
            } else {
                CoachWidgetStore.ToneColors neutral = CoachWidgetStore.getToneColors(palette, "NEUTRAL");
                applyTileBackground(context, rv, R.id.w_next_bg, DEFAULT_HALF_TILE_W_PX, DEFAULT_ROOT_H_PX, innerRadiusDp, neutral, borderWidthDp, isAngular);
                rv.setTextViewText(R.id.w_next_badge, context.getString(R.string.widget_badge_next));
                rv.setTextColor(R.id.w_next_badge, withAlpha(neutral.ink, 0.72f));
                rv.setTextViewText(R.id.w_next_group, groupName);
                rv.setTextColor(R.id.w_next_group, withAlpha(neutral.ink, 0.56f));
                rv.setTextViewText(R.id.w_next_dur, "");
                rv.setImageViewResource(R.id.w_next_icon, R.drawable.ic_widget_calendar);
                rv.setInt(R.id.w_next_icon, "setColorFilter", neutral.accent);
                rv.setTextViewText(R.id.w_next_time, context.getString(R.string.widget_rest_day));
                rv.setTextColor(R.id.w_next_time, neutral.ink);
            }

            // Click actions
            rv.setOnClickPendingIntent(R.id.w_now_group_chip, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_CYCLE_GROUP, REQ_CYCLE_GROUP));
            rv.setOnClickPendingIntent(R.id.w_next_group_chip, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_CYCLE_GROUP, REQ_CYCLE_GROUP));
            rv.setOnClickPendingIntent(R.id.w_now_tile, buildPopupPendingIntent(context, "now", REQ_POPUP_NOW));
            rv.setOnClickPendingIntent(R.id.w_next_tile, buildPopupPendingIntent(context, "next", REQ_POPUP_NEXT));

            mgr.updateAppWidget(id, rv);
        }
    }

    private static void bindBlockSection(Context context, RemoteViews rv, JSONObject palette, ResolvedBlocks resolved) {
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float innerRadiusDp = isAngular ? 0f : (float) palette.optDouble("innerRadiusDp", 16.0);
        float borderWidthDp = resolveEffectiveBorderWidth(palette, isPop);
        String groupName = resolved.group != null ? resolved.group.optString("groupName", "") : "";

        JSONObject block = resolved.nowBlock;
        JSONArray lanes = block != null ? block.optJSONArray("lanes") : null;
        boolean showSplit = block != null && block.optBoolean("isSplit", false) && lanes != null && lanes.length() >= 2;

        if (showSplit) {
            rv.setViewVisibility(R.id.w_block_single, View.GONE);
            rv.setViewVisibility(R.id.w_block_split, View.VISIBLE);

            JSONObject laneA = lanes.optJSONObject(0);
            JSONObject laneB = lanes.optJSONObject(1);
            String timeText = formatBlockTime(block);
            String durText = formatDuration(block.optInt("minutes", 0));

            bindSplitLane(
                context, rv, palette, innerRadiusDp, borderWidthDp, isAngular,
                laneA, "A", groupName, timeText, durText,
                R.id.w_lane_a_bg, R.id.w_lane_a_tag, R.id.w_lane_a_group, R.id.w_lane_a_dur, R.id.w_lane_a_icon, R.id.w_lane_a_time
            );
            bindSplitLane(
                context, rv, palette, innerRadiusDp, borderWidthDp, isAngular,
                laneB, "B", groupName, timeText, durText,
                R.id.w_lane_b_bg, R.id.w_lane_b_tag, R.id.w_lane_b_group, R.id.w_lane_b_dur, R.id.w_lane_b_icon, R.id.w_lane_b_time
            );

            rv.setOnClickPendingIntent(R.id.w_lane_a, buildPopupPendingIntent(context, "splitA", REQ_POPUP_SPLIT_A));
            rv.setOnClickPendingIntent(R.id.w_lane_b, buildPopupPendingIntent(context, "splitB", REQ_POPUP_SPLIT_B));
            rv.setOnClickPendingIntent(R.id.w_block_split, buildPopupPendingIntent(context, "split", REQ_POPUP_SPLIT));
            return;
        }

        rv.setViewVisibility(R.id.w_block_split, View.GONE);
        rv.setViewVisibility(R.id.w_block_single, View.VISIBLE);

        if (block != null) {
            String toneKey = resolvePrimaryTone(block);
            CoachWidgetStore.ToneColors tone = CoachWidgetStore.getToneColors(palette, toneKey);
            applyTileBackground(context, rv, R.id.w_block_bg, DEFAULT_TILE_W_PX, DEFAULT_TILE_H_PX, innerRadiusDp, tone, borderWidthDp, isAngular);
            rv.setTextViewText(
                R.id.w_block_badge,
                context.getString(resolved.nowShowsNextBadge ? R.string.widget_badge_next : R.string.widget_badge_now)
            );
            rv.setTextColor(R.id.w_block_badge, withAlpha(tone.ink, 0.78f));
            rv.setTextViewText(R.id.w_block_group, groupName);
            rv.setTextColor(R.id.w_block_group, withAlpha(tone.ink, 0.6f));
            rv.setTextViewText(R.id.w_block_dur, formatDuration(block.optInt("minutes", 0)));
            rv.setTextColor(R.id.w_block_dur, withAlpha(tone.ink, 0.65f));
            rv.setImageViewResource(R.id.w_block_icon, iconResForKey(block.optString("iconKey", "PREP")));
            rv.setInt(R.id.w_block_icon, "setColorFilter", tone.accent);
            rv.setTextViewText(R.id.w_block_time, formatBlockTime(block));
            rv.setTextColor(R.id.w_block_time, tone.ink);
        } else {
            CoachWidgetStore.ToneColors neutral = CoachWidgetStore.getToneColors(palette, "NEUTRAL");
            applyTileBackground(context, rv, R.id.w_block_bg, DEFAULT_TILE_W_PX, DEFAULT_TILE_H_PX, innerRadiusDp, neutral, borderWidthDp, isAngular);
            rv.setTextViewText(R.id.w_block_badge, context.getString(R.string.widget_badge_now));
            rv.setTextColor(R.id.w_block_badge, withAlpha(neutral.ink, 0.72f));
            rv.setTextViewText(R.id.w_block_group, groupName);
            rv.setTextColor(R.id.w_block_group, withAlpha(neutral.ink, 0.56f));
            rv.setTextViewText(R.id.w_block_dur, "");
            rv.setImageViewResource(R.id.w_block_icon, R.drawable.ic_widget_calendar);
            rv.setInt(R.id.w_block_icon, "setColorFilter", neutral.accent);
            rv.setTextViewText(R.id.w_block_time, context.getString(R.string.widget_rest_day));
            rv.setTextColor(R.id.w_block_time, neutral.ink);
        }

        rv.setOnClickPendingIntent(R.id.w_group_chip, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_CYCLE_GROUP, REQ_CYCLE_GROUP));
        rv.setOnClickPendingIntent(R.id.w_block_single, buildPopupPendingIntent(context, "now", REQ_POPUP_NOW));
    }

    private static void bindSplitLane(
        Context context,
        RemoteViews rv,
        JSONObject palette,
        float innerRadiusDp,
        float borderWidthDp,
        boolean isAngular,
        JSONObject lane,
        String fallbackTag,
        String groupName,
        String timeText,
        String durText,
        int bgId,
        int tagId,
        int groupId,
        int durId,
        int iconId,
        int timeId
    ) {
        String toneKey = lane != null ? lane.optString("tone", "FX") : "FX";
        String tag = lane != null ? lane.optString("tag", fallbackTag) : fallbackTag;
        if (tag == null || tag.trim().isEmpty()) tag = fallbackTag;
        String iconKey = lane != null ? lane.optString("iconKey", "FX") : "FX";

        CoachWidgetStore.ToneColors tone = CoachWidgetStore.getToneColors(palette, toneKey);
        applyTileBackground(context, rv, bgId, DEFAULT_HALF_TILE_W_PX, DEFAULT_TILE_H_PX, innerRadiusDp, tone, borderWidthDp, isAngular);
        rv.setTextViewText(tagId, tag);
        rv.setTextColor(tagId, withAlpha(tone.ink, 0.8f));
        rv.setTextViewText(groupId, groupName);
        rv.setTextColor(groupId, withAlpha(tone.ink, 0.58f));
        rv.setTextViewText(durId, durText);
        rv.setTextColor(durId, withAlpha(tone.ink, 0.65f));
        rv.setImageViewResource(iconId, iconResForKey(iconKey));
        rv.setInt(iconId, "setColorFilter", tone.accent);
        rv.setTextViewText(timeId, timeText);
        rv.setTextColor(timeId, tone.ink);
    }

    private static void bindMusicStrip(Context context, RemoteViews rv, JSONObject palette, JSONObject group, boolean compact) {
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float innerRadiusDp = isAngular ? 0f : (float) palette.optDouble("innerRadiusDp", 16.0);
        float borderWidthDp = resolveEffectiveBorderWidth(palette, isPop);

        CoachWidgetStore.ToneColors musicTone = CoachWidgetStore.getToneColors(palette, "PH");
        applyTileBackground(
            context, rv, R.id.w_music_bg,
            compact ? DEFAULT_HALF_TILE_W_PX : DEFAULT_STRIP_W_PX,
            DEFAULT_STRIP_H_PX,
            innerRadiusDp, musicTone, borderWidthDp, isAngular
        );

        String groupId = group != null ? group.optString("groupId", "") : "";
        JSONArray queue = CoachWidgetStore.getActiveGroupQueue(context);
        int queueLen = queue.length();
        int idx = 0;
        JSONObject currentTrack = null;
        if (queueLen > 0) {
            idx = CoachWidgetStore.getGroupQueueIndex(context, groupId);
            idx = ((idx % queueLen) + queueLen) % queueLen;
            currentTrack = queue.optJSONObject(idx);
        }

        JSONObject musicState = CoachWidgetStore.getMusicState(context);
        boolean isPlayingAny = musicState.optBoolean("playing", false);
        String playingGroupId = musicState.optString("groupId", "");
        String playingAssignmentId = musicState.optString("assignmentId", "");
        String currentAssignmentId = currentTrack != null ? currentTrack.optString("assignmentId", "") : "";

        boolean matchesCurrentTrack = queueLen == 0
            || playingGroupId.isEmpty()
            || (playingGroupId.equals(groupId)
                && (playingAssignmentId.isEmpty() || playingAssignmentId.equals(currentAssignmentId)));
        boolean showPauseIcon = isPlayingAny && matchesCurrentTrack;

        String title;
        if (currentTrack != null) {
            title = currentTrack.optString("title", "");
            if (title.isEmpty()) {
                title = currentTrack.optString("targetLabel", context.getString(R.string.widget_no_music));
            }
        } else {
            String fallbackTitle = musicState.optString("title", "");
            title = !fallbackTitle.isEmpty() ? fallbackTitle : context.getString(R.string.widget_no_music);
        }

        rv.setTextViewText(R.id.w_music_title, title);
        rv.setTextColor(R.id.w_music_title, musicTone.ink);
        rv.setInt(R.id.w_music_icon, "setColorFilter", musicTone.accent);
        rv.setInt(R.id.w_music_prev, "setColorFilter", musicTone.ink);
        rv.setInt(R.id.w_music_next, "setColorFilter", musicTone.ink);

        rv.setImageViewResource(R.id.w_music_play, showPauseIcon ? R.drawable.ic_widget_pause : R.drawable.ic_widget_play);
        rv.setInt(R.id.w_music_play, "setColorFilter", readableOn(musicTone.accent));
        applyButtonPillTint(rv, R.id.w_music_play, musicTone.accent);

        int progressPct = 0;
        if (matchesCurrentTrack) {
            double dur = musicState.optDouble("durationSec", 0.0);
            if (dur <= 0.0 && currentTrack != null) {
                dur = currentTrack.optDouble("durationSec", 0.0);
            }
            double pos = musicState.optDouble("positionSec", 0.0);
            if (dur > 0.0) {
                progressPct = (int) Math.max(0L, Math.min(100L, Math.round((pos / dur) * 100.0)));
            }
        }
        rv.setProgressBar(R.id.w_music_progress, 100, progressPct, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            rv.setColorStateList(R.id.w_music_progress, "setProgressTintList", ColorStateList.valueOf(musicTone.accent));
            rv.setColorStateList(R.id.w_music_progress, "setProgressBackgroundTintList", ColorStateList.valueOf(withAlpha(musicTone.ink, 0.18f)));
        }

        if (!compact) {
            rv.setTextViewText(R.id.w_music_count, queueLen > 0 ? (idx + 1) + "/" + queueLen : "");
            rv.setTextColor(R.id.w_music_count, withAlpha(musicTone.ink, 0.65f));
            rv.setInt(R.id.w_music_close, "setColorFilter", withAlpha(musicTone.ink, 0.72f));
            rv.setOnClickPendingIntent(R.id.w_music_close, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_MUSIC_CLOSE, REQ_MUSIC_CLOSE));
        }

        rv.setOnClickPendingIntent(R.id.w_music_prev, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_MUSIC_PREV, REQ_MUSIC_PREV));
        rv.setOnClickPendingIntent(R.id.w_music_play, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_MUSIC_PLAY_PAUSE, REQ_MUSIC_PLAY_PAUSE));
        rv.setOnClickPendingIntent(R.id.w_music_next, buildActionPendingIntent(context, CoachWidgetActionReceiver.ACTION_MUSIC_NEXT, REQ_MUSIC_NEXT));
    }

    private static void bindTimerStrip(Context context, RemoteViews rv, JSONObject palette, JSONObject timer, boolean compact) {
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float innerRadiusDp = isAngular ? 0f : (float) palette.optDouble("innerRadiusDp", 16.0);
        float borderWidthDp = resolveEffectiveBorderWidth(palette, isPop);

        String mode = timer != null ? timer.optString("mode", "STOPWATCH") : "STOPWATCH";
        boolean running = timer != null && timer.optBoolean("running", false);
        boolean muted = timer != null && timer.optBoolean("muted", false);
        String phase = timer != null ? timer.optString("tabataPhase", "IDLE") : "IDLE";

        String toneKey = "NEUTRAL";
        if ("TABATA".equals(mode) && ("WORK".equals(phase) || "REST".equals(phase))) {
            toneKey = "WORK".equals(phase) ? "FAIL" : "OK";
        } else if ("COUNTDOWN".equals(mode)) {
            toneKey = "SR";
        } else if ("TABATA".equals(mode)) {
            toneKey = "COND";
        }

        CoachWidgetStore.ToneColors timerTone = CoachWidgetStore.getToneColors(palette, toneKey);
        applyTileBackground(
            context, rv, R.id.w_timer_bg,
            compact ? DEFAULT_HALF_TILE_W_PX : DEFAULT_STRIP_W_PX,
            DEFAULT_STRIP_H_PX,
            innerRadiusDp, timerTone, borderWidthDp, isAngular
        );

        String modeLabel;
        if ("COUNTDOWN".equals(mode)) {
            modeLabel = context.getString(R.string.widget_timer_mode_tmr);
        } else if ("TABATA".equals(mode)) {
            modeLabel = context.getString(R.string.widget_timer_mode_tab);
        } else {
            modeLabel = context.getString(R.string.widget_timer_mode_sw);
        }

        rv.setTextViewText(R.id.w_timer_mode_btn, modeLabel);
        rv.setTextColor(R.id.w_timer_mode_btn, timerTone.ink);
        applyButtonPillTint(rv, R.id.w_timer_mode_btn, withAlpha(timerTone.accent, 0.22f));

        long nowMs = System.currentTimeMillis();
        long elapsedReal = SystemClock.elapsedRealtime();

        if (running) {
            rv.setViewVisibility(R.id.w_timer_readout, View.GONE);
            rv.setViewVisibility(R.id.w_timer_chrono, View.VISIBLE);
            rv.setTextColor(R.id.w_timer_chrono, timerTone.ink);

            if ("COUNTDOWN".equals(mode)) {
                long remMs = CoachWidgetTimerController.computeCountdownRemainingMs(timer, nowMs);
                rv.setChronometer(R.id.w_timer_chrono, elapsedReal + remMs, null, true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    rv.setChronometerCountDown(R.id.w_timer_chrono, true);
                }
            } else if ("TABATA".equals(mode)) {
                long remMs = CoachWidgetTimerController.computeTabataRemainingMs(timer, nowMs);
                rv.setChronometer(R.id.w_timer_chrono, elapsedReal + remMs, null, true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    rv.setChronometerCountDown(R.id.w_timer_chrono, true);
                }
            } else {
                long elapsedMs = CoachWidgetTimerController.computeStopwatchElapsedMs(timer, nowMs);
                rv.setChronometer(R.id.w_timer_chrono, elapsedReal - elapsedMs, null, true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    rv.setChronometerCountDown(R.id.w_timer_chrono, false);
                }
            }
        } else {
            rv.setViewVisibility(R.id.w_timer_chrono, View.GONE);
            rv.setViewVisibility(R.id.w_timer_readout, View.VISIBLE);
            rv.setChronometer(R.id.w_timer_chrono, elapsedReal, null, false);
            long displayMs;
            if ("COUNTDOWN".equals(mode)) {
                displayMs = CoachWidgetTimerController.computeCountdownRemainingMs(timer, nowMs);
            } else if ("TABATA".equals(mode)) {
                displayMs = CoachWidgetTimerController.computeTabataRemainingMs(timer, nowMs);
            } else {
                displayMs = CoachWidgetTimerController.computeStopwatchElapsedMs(timer, nowMs);
            }
            rv.setTextViewText(R.id.w_timer_readout, formatClock(displayMs));
            rv.setTextColor(R.id.w_timer_readout, timerTone.ink);
        }

        rv.setImageViewResource(R.id.w_timer_toggle, running ? R.drawable.ic_widget_pause : R.drawable.ic_widget_play);
        rv.setInt(R.id.w_timer_toggle, "setColorFilter", readableOn(timerTone.accent));
        applyButtonPillTint(rv, R.id.w_timer_toggle, timerTone.accent);

        if (!compact) {
            rv.setInt(R.id.w_timer_icon, "setColorFilter", timerTone.accent);
            rv.setInt(R.id.w_timer_mute_icon, "setColorFilter", withAlpha(timerTone.ink, 0.72f));
            rv.setViewVisibility(R.id.w_timer_mute_icon, muted ? View.VISIBLE : View.GONE);
            rv.setInt(R.id.w_timer_skip, "setColorFilter", timerTone.ink);
            rv.setViewVisibility(R.id.w_timer_skip, "TABATA".equals(mode) ? View.VISIBLE : View.GONE);
            rv.setInt(R.id.w_timer_reset, "setColorFilter", timerTone.ink);

            rv.setOnClickPendingIntent(R.id.w_timer_skip, buildTimerPendingIntent(context, CoachWidgetTimerController.ACTION_SKIP_PHASE, REQ_TIMER_SKIP));
            rv.setOnClickPendingIntent(R.id.w_timer_reset, buildTimerPendingIntent(context, CoachWidgetTimerController.ACTION_RESET, REQ_TIMER_RESET));
        }

        rv.setOnClickPendingIntent(R.id.w_timer_mode_btn, buildTimerPendingIntent(context, CoachWidgetTimerController.ACTION_CYCLE_MODE, REQ_TIMER_CYCLE_MODE));
        rv.setOnClickPendingIntent(R.id.w_timer_readout, buildTimerPendingIntent(context, CoachWidgetTimerController.ACTION_CYCLE_PRESET, REQ_TIMER_CYCLE_PRESET));
        rv.setOnClickPendingIntent(R.id.w_timer_toggle, buildTimerPendingIntent(context, CoachWidgetTimerController.ACTION_TOGGLE, REQ_TIMER_TOGGLE));
    }

    private static void applyTileBackground(
        Context context,
        RemoteViews rv,
        int bgViewId,
        int wPx,
        int hPx,
        float radiusDp,
        CoachWidgetStore.ToneColors tone,
        float borderWidthDp,
        boolean isAngular
    ) {
        rv.setInt(bgViewId, "setBackgroundColor", Color.TRANSPARENT);
        rv.setImageViewBitmap(
            bgViewId,
            renderShape(context, wPx, hPx, radiusDp, tone.bg, tone.border, borderWidthDp, isAngular)
        );
    }

    private static void applyButtonPillTint(RemoteViews rv, int viewId, int color) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            rv.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(color));
        } else {
            rv.setInt(viewId, "setBackgroundColor", color);
        }
    }

    private static float resolveEffectiveBorderWidth(JSONObject palette, boolean isPop) {
        float bw = (float) palette.optDouble("borderWidthDp", 1.0);
        if (isPop && bw < 2f) return 2f;
        return Math.max(0f, bw);
    }

    static ResolvedBlocks resolveBlocks(JSONObject group, int nowMin) {
        if (group == null) {
            return new ResolvedBlocks(null, null, null, false, true, null);
        }
        JSONObject nextFuture = group.optJSONObject("nextFutureBlock");
        JSONArray blocks = group.optJSONArray("blocks");
        if (blocks == null || blocks.length() == 0) {
            return new ResolvedBlocks(group, null, nextFuture, false, true, nextFuture);
        }

        int activeIdx = -1;
        int upcomingIdx = -1;
        for (int i = 0; i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b == null) continue;
            int start = parseTimeMinutes(b.optString("startTime", ""));
            int end = parseTimeMinutes(b.optString("endTime", ""));
            if (start >= 0 && end > start) {
                if (nowMin >= start && nowMin < end) {
                    activeIdx = i;
                    break;
                }
                if (upcomingIdx < 0 && start > nowMin) {
                    upcomingIdx = i;
                }
            }
        }

        if (activeIdx >= 0) {
            JSONObject nowB = blocks.optJSONObject(activeIdx);
            JSONObject nextB = activeIdx + 1 < blocks.length() ? blocks.optJSONObject(activeIdx + 1) : nextFuture;
            return new ResolvedBlocks(group, nowB, nextB, false, false, nextFuture);
        }
        if (upcomingIdx >= 0) {
            JSONObject nowB = blocks.optJSONObject(upcomingIdx);
            JSONObject nextB = upcomingIdx + 1 < blocks.length() ? blocks.optJSONObject(upcomingIdx + 1) : nextFuture;
            return new ResolvedBlocks(group, nowB, nextB, true, false, nextFuture);
        }
        return new ResolvedBlocks(group, null, nextFuture, false, true, nextFuture);
    }

    static int currentMinuteOfDay() {
        Calendar cal = Calendar.getInstance();
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
    }

    static int parseTimeMinutes(String hhmm) {
        if (hhmm == null) return -1;
        String trimmed = hhmm.trim();
        int colon = trimmed.indexOf(':');
        if (colon <= 0 || colon >= trimmed.length() - 1) return -1;
        try {
            int h = Integer.parseInt(trimmed.substring(0, colon));
            int m = Integer.parseInt(trimmed.substring(colon + 1));
            if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
            return h * 60 + m;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    static String formatBlockTime(JSONObject block) {
        if (block == null) return "";
        String start = block.optString("startTime", "");
        String end = block.optString("endTime", "");
        if (!start.isEmpty() && !end.isEmpty()) {
            return start + "\u2013" + end;
        }
        return !start.isEmpty() ? start : end;
    }

    static String formatDuration(int minutes) {
        if (minutes <= 0) return "";
        if (minutes < 60) return minutes + "m";
        int h = minutes / 60;
        int m = minutes % 60;
        return m == 0 ? h + "h" : h + "h " + m + "m";
    }

    static String formatClock(long ms) {
        long totalSec = Math.max(0L, (ms + 999L) / 1000L);
        if (ms == 0L) totalSec = 0L;
        long h = totalSec / 3600L;
        long m = (totalSec % 3600L) / 60L;
        long s = totalSec % 60L;
        if (h > 0L) {
            return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        }
        return String.format(Locale.US, "%02d:%02d", m, s);
    }

    static String resolvePrimaryTone(JSONObject block) {
        if (block == null) return "NEUTRAL";
        String tone = block.optString("tone", "");
        if (!tone.isEmpty()) return tone;
        String iconKey = block.optString("iconKey", "");
        if (!iconKey.isEmpty()) return iconKey;
        return "NEUTRAL";
    }

    static int withAlpha(int color, float alphaFactor) {
        int baseAlpha = Color.alpha(color);
        int alpha = Math.max(0, Math.min(255, Math.round(baseAlpha * alphaFactor)));
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }

    static int readableOn(int bgColor) {
        double lum = (0.299 * Color.red(bgColor) + 0.587 * Color.green(bgColor) + 0.114 * Color.blue(bgColor)) / 255.0;
        return lum > 0.6 ? 0xFF141418 : 0xFFFFFFFF;
    }

    private static PendingIntent buildActionPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, CoachWidgetActionReceiver.class);
        intent.setAction(action);
        intent.setPackage(context.getPackageName());
        return PendingIntent.getBroadcast(context, requestCode, intent, immutableUpdateFlags());
    }

    private static PendingIntent buildTimerPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, CoachWidgetTimerController.class);
        intent.setAction(action);
        intent.setPackage(context.getPackageName());
        return PendingIntent.getBroadcast(context, requestCode, intent, immutableUpdateFlags());
    }

    private static PendingIntent buildPopupPendingIntent(Context context, String target, int requestCode) {
        Intent intent = new Intent(context, WidgetBlockPopupActivity.class);
        intent.putExtra(WidgetBlockPopupActivity.EXTRA_TARGET, target);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, immutableUpdateFlags());
    }

    private static int immutableUpdateFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return flags;
    }
}
