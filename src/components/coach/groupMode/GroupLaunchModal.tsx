import { CalendarClock, Check, Lock, UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { isAndroidApp } from '../../../utils/android';
import { extractBlockActivityIcons, sortGroupAthletesForRoster } from '../../../utils/coachGroupMode';
import { resolveEffectiveGroupDay } from '../../../utils/coachSchedule';
import { cn } from '../../../utils/cn';
import { todayKey } from '../../../utils/dates';
import { SwitchRow } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';
import { GroupPinModal } from './GroupPinModal';
import { ActivityIconBadge } from './GroupScheduleModal';

/**
 * Focus-Mode-style launch confirmation sheet opened from Coach Header's top-left Group Mode button.
 * Lets the Coach pick the active group, preview today's Coach-planned rotations, set/change the
 * 4-digit Coach PIN, and configure read-only Apparatus lock, Wake Lock, and Android Screen Pinning.
 */
export function GroupLaunchModal({ onClose }: { onClose: () => void }) {
  const { state, t } = useAppState();
  const { groupModeSettings, launchGroupMode } = useCoachGroupMode();
  const gm = t.coach.groupMode;
  const today = todayKey();

  const groups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary),
    [state.coachGroups],
  );
  const allLaunchableGroups = groups.length > 0 ? groups : state.coachGroups;

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    if (groupModeSettings.lastGroupId && allLaunchableGroups.some((g) => g.id === groupModeSettings.lastGroupId)) {
      return groupModeSettings.lastGroupId;
    }
    return allLaunchableGroups[0]?.id ?? '';
  });
  const [pin, setPin] = useState<string>(groupModeSettings.pin ?? '');
  const [lockApparatusTab, setLockApparatusTab] = useState<boolean>(groupModeSettings.lockApparatusTab);
  const [keepScreenAwake, setKeepScreenAwake] = useState<boolean>(groupModeSettings.keepScreenAwake);
  const [androidPinScreen, setAndroidPinScreen] = useState<boolean>(groupModeSettings.androidPinScreen);
  const [pinModal, setPinModal] = useState<'CREATE' | 'VERIFY_THEN_CHANGE' | 'CREATE_AND_LAUNCH' | null>(null);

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
    if (!pin) {
      setPinModal('CREATE_AND_LAUNCH');
      return;
    }
    launchGroupMode({
      groupId: selectedGroup.id,
      pin,
      lockApparatusTab,
      keepScreenAwake,
      androidPinScreen: showAndroidPin && androidPinScreen,
    });
  };

  return (
    <>
      <Modal
        title={gm.title}
        eyebrow={gm.subtitle}
        onClose={onClose}
        tall
        tone={tone}
        headerAction={
          <span className="kh-tile-icon" data-tone={tone} data-tone-ink aria-hidden="true">
            <UsersRound size={20} />
          </span>
        }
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
          <div className="space-y-2">
            <div className="kh-label">{gm.pickGroup}</div>
            {allLaunchableGroups.length === 0 ? (
              <EmptyHint variant="inset">{gm.noGroupsHint}</EmptyHint>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      className={cn(
                        'pressable flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-colors',
                        active
                          ? 'kh-tile border-tone-border ring-2 ring-tone-border'
                          : 'border-line bg-inset hover:bg-hover',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          data-tone={g.tone}
                          className="size-3 flex-none rounded-full bg-tone-accent"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-extrabold" data-tone-ink={active ? '' : undefined}>
                            {g.name}
                          </span>
                          <span className="block text-xs font-semibold text-muted tabular-nums">
                            {r.presentAthletes.length}/{r.allOrdered.length} {t.coach.groups.athletes.toLowerCase()}
                          </span>
                        </span>
                      </span>
                      {active && (
                        <span className="grid size-6 flex-none place-items-center rounded-full bg-card text-ink">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {selectedGroup && roster && roster.allOrdered.length === 0 && (
              <p className="text-xs font-bold text-fail-accent">{gm.noAthletesInGroup}</p>
            )}
          </div>

          {/* 2. Today's planned rotations preview */}
          {selectedGroup && (
            <div className="kh-card space-y-2 p-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                <CalendarClock size={14} aria-hidden="true" />
                <span>{gm.rotationsPreview}</span>
              </div>
              {effectiveDay?.isRest ? (
                <p className="text-xs font-semibold text-muted">{gm.restDayToday}</p>
              ) : plannedBlocks.length === 0 ? (
                <p className="text-xs font-semibold text-muted">{gm.noRotationsToday}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {plannedBlocks.map((blk) => {
                    const icons = extractBlockActivityIcons(blk, selectedGroup);
                    return (
                      <div
                        key={blk.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-inset px-2 py-1"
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
                              size="sm"
                            />
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. Coach 4-digit PIN */}
          <div className="kh-card flex items-center justify-between gap-3 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="grid size-9 flex-none place-items-center rounded-xl bg-tone text-tone-ink"
                data-tone={pin ? 'OK' : 'COND'}
                data-tone-ink
              >
                <Lock size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-extrabold">{gm.pinSection}</div>
                <div className="text-xs font-medium text-muted">
                  {pin ? gm.pinSavedHint : gm.pinSetupHint}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="kh-btn pressable flex-none"
              data-size="sm"
              data-variant={pin ? undefined : 'tone'}
              data-tone="COND"
              onClick={() => setPinModal(pin ? 'VERIFY_THEN_CHANGE' : 'CREATE')}
            >
              {pin ? gm.changePinBtn : gm.setPinBtn}
            </button>
          </div>

          {/* 4. Safeguards */}
          <div className="kh-card divide-y divide-line px-3">
            <SwitchRow
              label={gm.lockApparatusLabel}
              hint={gm.lockApparatusHint}
              checked={lockApparatusTab}
              onChange={setLockApparatusTab}
            />
            <SwitchRow
              label={gm.keepAwakeLabel}
              hint={gm.keepAwakeHint}
              checked={keepScreenAwake}
              onChange={setKeepScreenAwake}
            />
            {showAndroidPin && (
              <SwitchRow
                label={gm.androidPinLabel}
                hint={gm.androidPinHint}
                checked={androidPinScreen}
                onChange={setAndroidPinScreen}
              />
            )}
          </div>
        </div>
      </Modal>

      {pinModal === 'CREATE' && (
        <GroupPinModal
          mode="create"
          onCreated={(nextPin) => {
            setPin(nextPin);
            setPinModal(null);
          }}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'VERIFY_THEN_CHANGE' && (
        <GroupPinModal
          mode="verify"
          expectedPin={pin}
          onVerified={() => setPinModal('CREATE')}
          onClose={() => setPinModal(null)}
        />
      )}

      {pinModal === 'CREATE_AND_LAUNCH' && selectedGroup && (
        <GroupPinModal
          mode="create"
          prompt={gm.pinRequiredError}
          onCreated={(nextPin) => {
            setPin(nextPin);
            setPinModal(null);
            launchGroupMode({
              groupId: selectedGroup.id,
              pin: nextPin,
              lockApparatusTab,
              keepScreenAwake,
              androidPinScreen: showAndroidPin && androidPinScreen,
            });
          }}
          onClose={() => setPinModal(null)}
        />
      )}
    </>
  );
}
