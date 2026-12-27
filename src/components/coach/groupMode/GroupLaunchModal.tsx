import { KeyRound, Lock, UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { isAndroidApp } from '../../../utils/android';
import { extractBlockActivityIcons, sortGroupAthletesForRoster } from '../../../utils/coachGroupMode';
import { isGroupArchived } from '../../../utils/coachGroups';
import { hasCoachPin, hasCoachRecovery, hashCoachPin, hashRecoveryAnswer } from '../../../utils/coachPin';
import { resolveEffectiveGroupDay } from '../../../utils/coachSchedule';
import { todayKey } from '../../../utils/dates';
import { Field, SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';
import { GroupPinModal } from './GroupPinModal';
import { GroupPinRecoveryModal, GroupRecoverySetupModal } from './GroupPinRecoveryModal';
import { ActivityIconBadge } from './GroupScheduleModal';

/**
 * Launch sheet opened from Coach Header's Group Mode button.
 * Uses Kohei's standard modal controls (`.kh-chip` group selector, inset option rows,
 * compact PIN controls) with concise copy.
 */
export function GroupLaunchModal({ onClose }: { onClose: () => void }) {
  const { state, t } = useAppState();
  const { groupModeSettings, launchGroupMode, updateSessionSettings, emergencyResetAll } = useCoachGroupMode();
  const gm = t.coach.groupMode;
  const today = todayKey();

  const groups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary && !isGroupArchived(g)),
    [state.coachGroups],
  );
  const allLaunchableGroups = useMemo(
    () => (groups.length > 0 ? groups : state.coachGroups.filter((g) => !isGroupArchived(g))),
    [groups, state.coachGroups],
  );

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    if (groupModeSettings.lastGroupId && allLaunchableGroups.some((g) => g.id === groupModeSettings.lastGroupId)) {
      return groupModeSettings.lastGroupId;
    }
    return allLaunchableGroups[0]?.id ?? '';
  });
  const [lockApparatusTab, setLockApparatusTab] = useState<boolean>(groupModeSettings.lockApparatusTab);
  const [hideApparatusTab, setHideApparatusTab] = useState<boolean>(Boolean(groupModeSettings.hideApparatusTab));
  const [hideStatsTab, setHideStatsTab] = useState<boolean>(Boolean(groupModeSettings.hideStatsTab));
  const [keepScreenAwake, setKeepScreenAwake] = useState<boolean>(groupModeSettings.keepScreenAwake);
  const [androidPinScreen, setAndroidPinScreen] = useState<boolean>(groupModeSettings.androidPinScreen);
  const [pinModal, setPinModal] = useState<
    'CREATE' | 'VERIFY_THEN_CHANGE' | 'VERIFY_THEN_REMOVE' | 'VERIFY_THEN_RECOVERY' | 'RECOVERY_SETUP' | 'FORGOT_PIN' | null
  >(null);

  const hasPin = hasCoachPin(groupModeSettings);
  const hasRecovery = hasCoachRecovery(groupModeSettings);

  const selectedGroup = allLaunchableGroups.find((g) => g.id === selectedGroupId) ?? null;
  const roster = useMemo(
    () =>
      selectedGroup
        ? sortGroupAthletesForRoster(selectedGroup, state.coachAthletes, state.coachAttendance, today)
        : null,
    [selectedGroup, state.coachAthletes, state.coachAttendance, today],
  );

  const effectiveDay = useMemo(
    () => (selectedGroup ? resolveEffectiveGroupDay(state, selectedGroup, today) : null),
    [state, selectedGroup, today],
  );
  const plannedBlocks = useMemo(
    () => (effectiveDay && !effectiveDay.isRest ? effectiveDay.sessions.flatMap((s) => s.blocks) : []),
    [effectiveDay],
  );

  const canLaunchGroup = Boolean(selectedGroup && roster && roster.allOrdered.length > 0);
  const tone = selectedGroup?.tone ?? 'FX';
  const showAndroidPin = isAndroidApp();

  const handleStart = () => {
    if (!canLaunchGroup || !selectedGroup) return;
    launchGroupMode({
      groupId: selectedGroup.id,
      ...(hasPin ? { pinHash: groupModeSettings.pinHash, pin: groupModeSettings.pin } : {}),
      lockApparatusTab,
      hideApparatusTab,
      hideStatsTab,
      keepScreenAwake,
      androidPinScreen: showAndroidPin && androidPinScreen,
    });
  };

  return (
    <>
      <Modal
        title={gm.title}
        onClose={onClose}
        fitContent
        tone={tone}
        footer={
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="tone"
            data-tone={tone}
            data-size="lg"
            disabled={!canLaunchGroup}
            onClick={handleStart}
          >
            <UsersRound size={17} />
            {gm.launchConfirm}
          </button>
        }
      >
        <div className="space-y-4">
          {/* 1. Training group picker */}
          <Field label={gm.pickGroup}>
            {allLaunchableGroups.length === 0 ? (
              <EmptyHint variant="inset">{gm.noGroupsHint}</EmptyHint>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {allLaunchableGroups.map((g) => {
                  const r = sortGroupAthletesForRoster(g, state.coachAthletes, state.coachAttendance, today);
                  const active = g.id === selectedGroupId;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      data-tone={g.tone}
                      aria-pressed={active}
                      onClick={() => setSelectedGroupId(g.id)}
                      className="kh-chip pressable"
                    >
                      <span>{g.name}</span>
                      <span className="text-[11px] font-bold opacity-75 tabular-nums">
                        {r.presentAthletes.length}/{r.allOrdered.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {selectedGroup && roster && roster.allOrdered.length === 0 && (
              <p className="mt-1.5 text-xs font-bold text-fail-accent">{gm.noAthletesInGroup}</p>
            )}
          </Field>

          {/* 2. Today's planned rotations (compact icon strip, shown only when scheduled) */}
          {selectedGroup && (effectiveDay?.isRest || plannedBlocks.length > 0) && (
            <Field label={gm.rotationsPreview}>
              {effectiveDay?.isRest ? (
                <p className="text-xs font-semibold text-muted">{gm.restDayToday}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {plannedBlocks.map((blk) => {
                    const icons = extractBlockActivityIcons(blk, selectedGroup);
                    return (
                      <div
                        key={blk.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-inset py-1 pl-2.5 pr-1.5"
                      >
                        <span className="text-[11px] font-extrabold tabular-nums text-muted">
                          {blk.startTime}
                        </span>
                        <span className="flex items-center gap-1">
                          {icons.map((ic) => (
                            <ActivityIconBadge
                              key={`${blk.id}:${ic.laneId}`}
                              kind={ic.kind}
                              activity={ic.activity}
                              size="xs"
                            />
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Field>
          )}

          {/* 3. Session options */}
          <div className="divide-y divide-line rounded-2xl bg-inset px-3.5 [&>div]:min-h-12 [&>div]:py-2.5">
            <SwitchRow
              label={gm.hideApparatusLabel}
              checked={hideApparatusTab}
              onChange={setHideApparatusTab}
            />
            {!hideApparatusTab && (
              <SwitchRow
                label={gm.lockApparatusLabel}
                checked={lockApparatusTab}
                onChange={setLockApparatusTab}
              />
            )}
            <SwitchRow
              label={gm.hideStatsLabel}
              checked={hideStatsTab}
              onChange={setHideStatsTab}
            />
            <SwitchRow
              label={gm.keepAwakeLabel}
              checked={keepScreenAwake}
              onChange={setKeepScreenAwake}
            />
            {showAndroidPin && (
              <SwitchRow
                label={gm.androidPinLabel}
                checked={androidPinScreen}
                onChange={setAndroidPinScreen}
              />
            )}
          </div>

          {/* 4. Coach PIN & recovery */}
          <div className="divide-y divide-line rounded-2xl bg-inset px-3.5">
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                <Lock size={15} className="flex-none text-muted" aria-hidden="true" />
                <span className="truncate">{gm.pinSection}</span>
              </div>
              {hasPin ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="kh-btn pressable flex-none bg-card"
                    data-size="sm"
                    onClick={() => setPinModal('VERIFY_THEN_CHANGE')}
                  >
                    {gm.changePinBtn}
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable flex-none"
                    data-size="sm"
                    data-variant="danger"
                    onClick={() => setPinModal('VERIFY_THEN_REMOVE')}
                  >
                    {gm.removePinBtn}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="kh-btn pressable flex-none bg-card"
                  data-size="sm"
                  onClick={() => setPinModal('CREATE')}
                >
                  {gm.setPinBtn}
                </button>
              )}
            </div>

            {hasPin && (
              <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                  <KeyRound size={15} className="flex-none text-muted" aria-hidden="true" />
                  <span className="truncate">{gm.recoverySection}</span>
                </div>
                <button
                  type="button"
                  className="kh-btn pressable flex-none bg-card"
                  data-size="sm"
                  data-variant={hasRecovery ? undefined : 'tone'}
                  data-tone="COND"
                  onClick={() => setPinModal(hasRecovery ? 'VERIFY_THEN_RECOVERY' : 'RECOVERY_SETUP')}
                >
                  {hasRecovery ? gm.recoveryEditBtn : gm.recoverySetBtn}
                </button>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {pinModal === 'CREATE' && (
        <GroupPinModal
          mode="create"
          requireRecovery={!hasRecovery}
          initialRecoveryQuestion={groupModeSettings.recoveryQuestion}
          onCreated={(nextPin) => {
            updateSessionSettings({ pin: undefined, pinHash: hashCoachPin(nextPin) });
            setPinModal(null);
          }}
          onCreatedWithRecovery={({ pin: nextPin, recoveryQuestion, recoveryAnswer }) => {
            updateSessionSettings({
              pin: undefined,
              pinHash: hashCoachPin(nextPin),
              recoveryQuestion,
              recoveryAnswerHash: hashRecoveryAnswer(recoveryAnswer),
            });
            setPinModal(null);
          }}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'VERIFY_THEN_CHANGE' && (
        <GroupPinModal
          mode="verify"
          settings={groupModeSettings}
          onVerified={() => setPinModal('CREATE')}
          onForgotPin={() => setPinModal('FORGOT_PIN')}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'VERIFY_THEN_REMOVE' && (
        <GroupPinModal
          mode="verify"
          title={gm.removePinConfirmTitle}
          prompt={gm.removePinConfirmMsg}
          settings={groupModeSettings}
          onVerified={() => {
            updateSessionSettings({
              pin: undefined,
              pinHash: undefined,
              recoveryQuestion: undefined,
              recoveryAnswerHash: undefined,
            });
            setPinModal(null);
          }}
          onForgotPin={() => setPinModal('FORGOT_PIN')}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'VERIFY_THEN_RECOVERY' && (
        <GroupPinModal
          mode="verify"
          settings={groupModeSettings}
          onVerified={() => setPinModal('RECOVERY_SETUP')}
          onForgotPin={() => setPinModal('FORGOT_PIN')}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'RECOVERY_SETUP' && (
        <GroupRecoverySetupModal
          initialQuestion={groupModeSettings.recoveryQuestion}
          onSave={({ question, answer }) => {
            updateSessionSettings({
              recoveryQuestion: question,
              recoveryAnswerHash: hashRecoveryAnswer(answer),
            });
            setPinModal(null);
          }}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'FORGOT_PIN' && (
        <GroupPinRecoveryModal
          settings={groupModeSettings}
          onRecovered={(nextPin) => {
            updateSessionSettings({ pin: undefined, pinHash: hashCoachPin(nextPin) });
            setPinModal(null);
          }}
          onEmergencyReset={emergencyResetAll}
          onClose={() => setPinModal(null)}
        />
      )}
    </>
  );
}
