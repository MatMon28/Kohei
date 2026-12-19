import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { getAttemptIndex } from '../../utils/attempts';
import { formatDay, shiftDay, todayKey } from '../../utils/dates';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';

/** Month grid; days that hold any entry (attempts, conditioning, daily log, or custom markedDates) are highlighted with a dot. */
function CalendarModal({
  selectedDate,
  onSelectDate,
  markedDates,
  onClose,
}: {
  selectedDate: string;
  onSelectDate: (day: string) => void;
  markedDates?: Set<string>;
  onClose: () => void;
}) {
  const { state, t } = useApp();
  const { loggedDates } = getAttemptIndex(state);
  const marked = useMemo(() => {
    if (markedDates) return markedDates;
    const dates = new Set<string>(loggedDates);
    for (const log of state.prepLogs) dates.add(log.date);
    for (const meta of state.dayMeta) dates.add(meta.date);
    return dates;
  }, [markedDates, loggedDates, state.prepLogs, state.dayMeta]);

  const today = todayKey();
  return (
    <MonthCalendarModal
      mode="day"
      title={t.training.pickDay}
      anchorDate={selectedDate}
      selectedDate={selectedDate}
      markedDates={marked}
      markedAriaSuffix={t.training.hasLogs}
      prevLabel={t.training.prevDay}
      nextLabel={t.training.nextDay}
      footerLabel={t.training.goToday}
      onFooterClick={() => onSelectDate(today)}
      onSelectDay={onSelectDate}
      onClose={onClose}
    />
  );
}

/** `< Date >` switcher that leads straight into the apparatus rows (or Coach views). */
export function DayNavigator({
  date: controlledDate,
  onChange: controlledOnChange,
  markedDates,
  ignoreFocus = false,
}: {
  date?: string;
  onChange?: (day: string) => void;
  markedDates?: Set<string>;
  ignoreFocus?: boolean;
} = {}) {
  const { selectedDate: appDate, setSelectedDate: appSetDate, lang, t } = useApp();
  const selectedDate = controlledDate ?? appDate;
  const setSelectedDate = controlledOnChange ?? appSetDate;
  const { focusActive } = useFocus();
  const [calendar, setCalendar] = useState(false);
  const today = todayKey();
  const isToday = selectedDate === today;

  if (focusActive && !ignoreFocus) return null;

  return (
    <div data-tour-id="training-day-nav" className="space-y-1.5">
      <PeriodNavigator
        periodKey={selectedDate}
        label={(
          <span className="capitalize">
            {isToday ? `${t.common.today} · ` : ''}{formatDay(selectedDate, lang)}
          </span>
        )}
        pickLabel={t.training.pickDay}
        prevLabel={t.training.prevDay}
        nextLabel={t.training.nextDay}
        onStep={(delta) => setSelectedDate(shiftDay(selectedDate, delta))}
        onPick={() => setCalendar(true)}
        showReturn={!isToday}
        returnLabel={t.training.goToday}
        onReturn={() => setSelectedDate(today)}
      />
      {calendar && (
        <CalendarModal
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          markedDates={markedDates}
          onClose={() => setCalendar(false)}
        />
      )}
    </div>
  );
}
