import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { FocusCounterWidget } from '../../focus/FocusCounterWidget';

export function CoachCounterCard() {
  const {
    sizes,
    setWidgetSize,
    counter,
    closeWidget,
    incrementCounter,
    setCounterMode,
    addCounterEntry,
    removeCounterEntry,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
  } = useCoachWidgets();

  return (
    <FocusCounterWidget
      size={sizes.counter ?? 'STRIP'}
      controller={{
        mode: counter.mode,
        count: counter.count,
        entries: counter.entries,
        note: counter.note,
        onSizeChange: (next) => setWidgetSize('counter', next),
        onClose: () => closeWidget('counter'),
        incrementCounter,
        setCounterMode,
        addCounterEntry,
        removeCounterEntry,
        resetCounter,
        setCounterNote,
        saveAndNewCounter,
        widgetScope: 'coach',
      }}
    />
  );
}
