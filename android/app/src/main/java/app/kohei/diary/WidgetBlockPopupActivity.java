package app.kohei.diary;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import org.json.JSONArray;
import org.json.JSONObject;

public class WidgetBlockPopupActivity extends AppCompatActivity {
    public static final String EXTRA_TARGET = "target";

    private JSONObject palette;
    private JSONObject group;
    private CoachWidgetRenderer.ResolvedBlocks resolved;
    private String currentTarget = "now";

    private LinearLayout sheetView;
    private LinearLayout headerContainer;
    private LinearLayout linesContainer;
    private TextView jumpButton;
    private TextView openButton;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_widget_block_popup);

        View scrim = findViewById(R.id.popup_scrim);
        sheetView = findViewById(R.id.popup_sheet);
        headerContainer = findViewById(R.id.popup_header_container);
        linesContainer = findViewById(R.id.popup_lines_container);
        jumpButton = findViewById(R.id.popup_btn_jump);
        openButton = findViewById(R.id.popup_btn_open);

        scrim.setOnClickListener(v -> finish());
        sheetView.setOnClickListener(v -> {
            // Consume clicks inside the sheet so only the scrim dismisses.
        });

        Intent intent = getIntent();
        if (intent != null) {
            String target = intent.getStringExtra(EXTRA_TARGET);
            if (target != null && !target.trim().isEmpty()) {
                currentTarget = target.trim();
            }
        }

        palette = CoachWidgetStore.getThemePalette(this);
        group = CoachWidgetStore.getDisplayGroup(this);
        resolved = CoachWidgetRenderer.resolveBlocks(group, CoachWidgetRenderer.currentMinuteOfDay());

        applySheetStyle();
        renderContent();
    }

    private void applySheetStyle() {
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        int cardBg = CoachWidgetStore.parseColorSafe(palette.optString("card"), 0xFFFBF8F2);
        int border = CoachWidgetStore.parseColorSafe(palette.optString("border"), 0xFFE2D9C8);
        float radiusDp = isAngular ? 0f : (float) palette.optDouble("cardRadiusDp", 24.0);
        float borderDp = isPop ? 2f : Math.max(1f, (float) palette.optDouble("borderWidthDp", 1.0));
        sheetView.setBackground(makeRoundedDrawable(cardBg, border, borderDp, radiusDp));
    }

    private void renderContent() {
        headerContainer.removeAllViews();
        linesContainer.removeAllViews();

        boolean showingNext = "next".equals(currentTarget);
        JSONObject activeBlock = showingNext
            ? (resolved.nextBlock != null ? resolved.nextBlock : resolved.nextFutureBlock)
            : resolved.nowBlock;

        String groupName = group != null ? group.optString("groupName", "") : "";
        String groupId = group != null ? group.optString("groupId", "") : "";
        String blockId = activeBlock != null ? activeBlock.optString("id", "") : "";

        int textPrimary = CoachWidgetStore.parseColorSafe(palette.optString("textPrimary"), 0xFF24201C);
        int textMuted = CoachWidgetStore.parseColorSafe(palette.optString("textMuted"), 0xFF645C53);
        int insetBg = CoachWidgetStore.parseColorSafe(palette.optString("inset"), 0xFFEFE9DD);
        int borderColor = CoachWidgetStore.parseColorSafe(palette.optString("border"), 0xFFE2D9C8);
        int textOnInk = CoachWidgetStore.parseColorSafe(palette.optString("textOnInk"), 0xFFFFFFFF);
        boolean isAngular = palette.optBoolean("isAngular", false);
        boolean isPop = palette.optBoolean("isPop", false);
        float innerRadiusDp = isAngular ? 0f : (float) palette.optDouble("innerRadiusDp", 16.0);
        float borderDp = isPop ? 2f : Math.max(1f, (float) palette.optDouble("borderWidthDp", 1.0));

        if (activeBlock == null) {
            CoachWidgetStore.ToneColors neutral = CoachWidgetStore.getToneColors(palette, "NEUTRAL");
            String badge = getString(showingNext ? R.string.widget_badge_next : R.string.widget_badge_now);
            headerContainer.addView(buildHeaderTile(
                neutral,
                badge,
                groupName,
                "",
                "CALENDAR",
                getString(R.string.widget_rest_day),
                "",
                innerRadiusDp,
                borderDp
            ));
        } else {
            JSONArray lanes = activeBlock.optJSONArray("lanes");
            boolean isSplit = activeBlock.optBoolean("isSplit", false) && lanes != null && lanes.length() >= 2;
            String badge = getString(showingNext || resolved.nowShowsNextBadge
                ? R.string.widget_badge_next
                : R.string.widget_badge_now);
            String dayLabel = activeBlock.optString("dayLabel", "");
            String chipGroup = !dayLabel.isEmpty() ? dayLabel : groupName;
            String placeName = activeBlock.optString("placeName", "");
            String timeText = CoachWidgetRenderer.formatBlockTime(activeBlock);
            String durText = CoachWidgetRenderer.formatDuration(activeBlock.optInt("minutes", 0));

            if (isSplit) {
                for (int i = 0; i < lanes.length(); i++) {
                    JSONObject lane = lanes.optJSONObject(i);
                    if (lane == null) continue;
                    String laneTag = lane.optString("tag", i == 0 ? "A" : "B");
                    String laneToneKey = lane.optString("tone", "FX");
                    CoachWidgetStore.ToneColors laneTone = CoachWidgetStore.getToneColors(palette, laneToneKey);
                    String laneLabel = lane.optString("label", "");
                    String headerGroup = laneLabel.isEmpty() ? chipGroup : chipGroup + " \u00B7 " + laneLabel;

                    LinearLayout laneHeader = buildHeaderTile(
                        laneTone,
                        badge + " " + laneTag,
                        headerGroup,
                        placeName,
                        lane.optString("iconKey", "FX"),
                        timeText,
                        durText,
                        innerRadiusDp,
                        borderDp
                    );
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    );
                    if (i > 0) lp.topMargin = dp(10);
                    linesContainer.addView(laneHeader, lp);

                    JSONArray laneLines = lane.optJSONArray("lines");
                    appendNumberedLines(laneLines, textPrimary, textMuted, dp(6));
                    String laneNote = lane.optString("coachNote", "");
                    if (!laneNote.isEmpty()) {
                        appendNoteBox(laneNote, laneTone, innerRadiusDp, borderDp);
                    }
                }
            } else {
                String toneKey = CoachWidgetRenderer.resolvePrimaryTone(activeBlock);
                CoachWidgetStore.ToneColors tone = CoachWidgetStore.getToneColors(palette, toneKey);
                headerContainer.addView(buildHeaderTile(
                    tone,
                    badge,
                    chipGroup,
                    placeName,
                    activeBlock.optString("iconKey", "PREP"),
                    timeText,
                    durText,
                    innerRadiusDp,
                    borderDp
                ));
                appendNumberedLines(activeBlock.optJSONArray("lines"), textPrimary, textMuted, 0);
                String note = activeBlock.optString("note", "");
                if (!note.isEmpty()) {
                    appendNoteBox(note, tone, innerRadiusDp, borderDp);
                }
            }
        }

        // Jump button (Peek NEXT / Back to NOW)
        boolean hasAlt = showingNext
            ? true
            : (resolved.nextBlock != null || resolved.nextFutureBlock != null);
        if (hasAlt) {
            jumpButton.setVisibility(View.VISIBLE);
            jumpButton.setText(showingNext ? R.string.widget_popup_back_now : R.string.widget_popup_peek_next);
            jumpButton.setTextColor(textPrimary);
            jumpButton.setBackground(makeRoundedDrawable(insetBg, borderColor, borderDp, innerRadiusDp));
            jumpButton.setOnClickListener(v -> {
                currentTarget = showingNext ? "now" : "next";
                renderContent();
            });
        } else {
            jumpButton.setVisibility(View.GONE);
        }

        // Open in Kohei button
        openButton.setText(R.string.widget_popup_open_app);
        openButton.setTextColor(textOnInk);
        openButton.setBackground(makeRoundedDrawable(textPrimary, Color.TRANSPARENT, 0f, innerRadiusDp));
        openButton.setOnClickListener(v -> {
            Intent launch = new Intent(this, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            launch.putExtra("openTab", "training");
            launch.putExtra("openGroupId", groupId);
            launch.putExtra("openBlockId", blockId);
            startActivity(launch);
            finish();
        });
    }

    private LinearLayout buildHeaderTile(
        CoachWidgetStore.ToneColors tone,
        String badge,
        String groupText,
        String placeName,
        String iconKey,
        String timeText,
        String durText,
        float radiusDp,
        float borderDp
    ) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(14), dp(12), dp(14), dp(12));
        box.setBackground(makeRoundedDrawable(tone.bg, tone.border, borderDp, radiusDp));

        LinearLayout topRow = new LinearLayout(this);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView badgeTv = new TextView(this);
        badgeTv.setText(badge);
        badgeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badgeTv.setTypeface(badgeTv.getTypeface(), Typeface.BOLD);
        badgeTv.setLetterSpacing(0.06f);
        badgeTv.setTextColor(CoachWidgetRenderer.withAlpha(tone.ink, 0.85f));
        topRow.addView(badgeTv);

        if (groupText != null && !groupText.isEmpty()) {
            TextView groupTv = new TextView(this);
            groupTv.setText(groupText);
            groupTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            groupTv.setTypeface(groupTv.getTypeface(), Typeface.BOLD);
            groupTv.setTextColor(CoachWidgetRenderer.withAlpha(tone.ink, 0.65f));
            LinearLayout.LayoutParams gp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            gp.leftMargin = dp(8);
            topRow.addView(groupTv, gp);
        }

        View spacer = new View(this);
        topRow.addView(spacer, new LinearLayout.LayoutParams(0, 0, 1f));

        if (durText != null && !durText.isEmpty()) {
            TextView durTv = new TextView(this);
            durTv.setText(durText);
            durTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            durTv.setTypeface(durTv.getTypeface(), Typeface.BOLD);
            durTv.setTextColor(CoachWidgetRenderer.withAlpha(tone.ink, 0.7f));
            topRow.addView(durTv);
        }
        box.addView(topRow);

        LinearLayout bottomRow = new LinearLayout(this);
        bottomRow.setOrientation(LinearLayout.HORIZONTAL);
        bottomRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        bp.topMargin = dp(8);

        ImageView icon = new ImageView(this);
        icon.setImageResource(CoachWidgetRenderer.iconResForKey(iconKey));
        icon.setColorFilter(tone.accent);
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        bottomRow.addView(icon, new LinearLayout.LayoutParams(dp(24), dp(24)));

        TextView timeTv = new TextView(this);
        timeTv.setText(timeText);
        timeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        timeTv.setTypeface(timeTv.getTypeface(), Typeface.BOLD);
        timeTv.setTextColor(tone.ink);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );
        tp.leftMargin = dp(10);
        bottomRow.addView(timeTv, tp);

        if (placeName != null && !placeName.isEmpty()) {
            TextView placeTv = new TextView(this);
            placeTv.setText(placeName);
            placeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            placeTv.setTextColor(CoachWidgetRenderer.withAlpha(tone.ink, 0.7f));
            bottomRow.addView(placeTv);
        }
        box.addView(bottomRow, bp);
        return box;
    }

    private void appendNumberedLines(JSONArray lines, int textPrimary, int textMuted, int topMarginPx) {
        if (lines == null || lines.length() == 0) return;
        for (int i = 0; i < lines.length(); i++) {
            String line = lines.optString(i, "").trim();
            if (line.isEmpty()) continue;

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.TOP);
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            rp.topMargin = i == 0 && topMarginPx > 0 ? topMarginPx : dp(6);

            TextView numTv = new TextView(this);
            numTv.setText((i + 1) + ".");
            numTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            numTv.setTypeface(numTv.getTypeface(), Typeface.BOLD);
            numTv.setTextColor(textMuted);
            LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(dp(22), LinearLayout.LayoutParams.WRAP_CONTENT);
            row.addView(numTv, np);

            TextView bodyTv = new TextView(this);
            bodyTv.setText(line);
            bodyTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            bodyTv.setTextColor(textPrimary);
            row.addView(bodyTv, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

            linesContainer.addView(row, rp);
        }
    }

    private void appendNoteBox(String note, CoachWidgetStore.ToneColors tone, float radiusDp, float borderDp) {
        TextView noteTv = new TextView(this);
        noteTv.setText(note);
        noteTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        noteTv.setTextColor(tone.ink);
        noteTv.setPadding(dp(12), dp(8), dp(12), dp(8));
        noteTv.setBackground(makeRoundedDrawable(tone.soft, tone.border, borderDp, radiusDp));
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        np.topMargin = dp(10);
        linesContainer.addView(noteTv, np);
    }

    private GradientDrawable makeRoundedDrawable(int fillColor, int borderColor, float borderWidthDp, float radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.RECTANGLE);
        d.setColor(fillColor);
        d.setCornerRadius(dpFloat(radiusDp));
        if (borderWidthDp > 0f && Color.alpha(borderColor) > 0) {
            d.setStroke(Math.max(1, dp(borderWidthDp)), borderColor);
        }
        return d;
    }

    private int dp(float value) {
        return Math.round(dpFloat(value));
    }

    private float dpFloat(float value) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics());
    }
}
