import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { FocusCounterWidget } from '../../focus/FocusCounterWidget';

export function CoachCounterCard() {
  const {
    sizes,
    setWidgetSize,
    counter,
    closeWidget,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
  } = useCoachWidgets();

  return (
    <FocusCounterWidget
      size={sizes.counter ?? 'STRIP'}
      controller={{
        count: counter.count,
        note: counter.note,
        onSizeChange: (next) => setWidgetSize('counter', next),
        onClose: () => closeWidget('counter'),
        incrementCounter,
        resetCounter,
        setCounterNote,
        saveAndNewCounter,
        widgetScope: 'coach',
      }}
    />
  );
}
