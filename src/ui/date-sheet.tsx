import { useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { isBefore, type Earliest } from '../forms/shared/engine';
import { MONTH_NAMES, monthGrid, readable, toDate, toDay, toMinute, WEEK_DAYS } from '../forms/shared/dates';
import { Icon } from './icon';
import { Button, Text } from './parts';
import { colours, corner, fonts, space, touch } from './theme';

const OLDEST_YEAR = 1900;
const YEARS_IN_ROW = 4;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const two = (number: number) => String(number).padStart(2, '0');

/** A calendar, with the time below it if the answer needs one. It never offers a day in the future, or before `earliest`. */
export function DateSheet({ title, value, withTime, yearFirst, earliest, onPick, onClose }: {
  title: string; value: string; withTime: boolean; yearFirst: boolean; earliest?: Earliest;
  onPick: (value: string) => void; onClose: () => void;
}) {
  const now = new Date();
  const today = toDay(now);
  const start = value ? toDate(value) : now;
  const [day, setDay] = useState(value ? toDay(start) : withTime ? today : '');
  const [hour, setHour] = useState(start.getHours());
  const [minute, setMinute] = useState(start.getMinutes());
  const [timesSet, setTimesSet] = useState(0);
  const [shown, setShown] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const [view, setView] = useState<'days' | 'years' | 'months'>(yearFirst && !value ? 'years' : 'days');

  const move = (by: number) => {
    const next = new Date(shown.year, shown.month + by, 1);
    setShown({ year: next.getFullYear(), month: next.getMonth() });
  };
  const [firstDay, lastDay] = [earliest?.date.slice(0, 10) ?? `${OLDEST_YEAR}-01-01`, today];
  const [firstYear, lastYear] = [Number(firstDay.slice(0, 4)), now.getFullYear()];
  const monthOf = (year: number, month: number) => `${year}-${two(month + 1)}`;
  const isOpen = (year: number, month: number) => (
    monthOf(year, month) >= firstDay.slice(0, 7) && monthOf(year, month) <= lastDay.slice(0, 7)
  );

  const setTime = (at: Date) => {
    setHour(at.getHours());
    setMinute(at.getMinutes());
    setTimesSet(timesSet + 1);
  };
  const pickDay = (picked: string) => {
    if (!withTime) {
      onPick(picked);
      return;
    }
    setDay(picked);
    // On the first day, the time starts at the earliest one.
    if (earliest && earliest.date.length > 10 && isBefore(`${picked} ${two(hour)}:${two(minute)}`, earliest.date)) {
      setTime(toDate(earliest.date));
    }
  };
  const pickNow = () => {
    const at = new Date();
    if (!withTime) {
      onPick(toDay(at));
      return;
    }
    setDay(toDay(at));
    setTime(at);
    setShown({ year: at.getFullYear(), month: at.getMonth() });
    setView('days');
  };

  const chosen = `${day} ${two(hour)}:${two(minute)}`;
  const problem = !withTime ? ''
    : chosen > toMinute(now) ? 'This time is in the future.'
    : earliest && isBefore(chosen, earliest.date) ? `This is before ${earliest.label}.` : '';
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaProvider>
        <Pressable accessible={false} style={styles.shade} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.bar}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              {earliest && <Text style={styles.limit}>{`Not before ${earliest.label}, ${readable(earliest.date)}`}</Text>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.square}>
              <Icon name="close" size={24} color={colours.text} />
            </Pressable>
          </View>

          <View style={styles.month}>
            <View style={styles.pickers}>
              <Picker
                label="Month" value={MONTH_NAMES[shown.month]} open={view === 'months'}
                onPress={() => setView(view === 'months' ? 'days' : 'months')}
              />
              <Picker
                label="Year" value={String(shown.year)} open={view === 'years'}
                onPress={() => setView(view === 'years' ? 'days' : 'years')}
              />
            </View>
            {view === 'days' && (
              <>
                <Arrow label="Previous Month" icon="previous" disabled={monthOf(shown.year, shown.month) <= firstDay.slice(0, 7)} onPress={() => move(-1)} />
                <Arrow label="Next Month" icon="forward" disabled={monthOf(shown.year, shown.month) >= lastDay.slice(0, 7)} onPress={() => move(1)} />
              </>
            )}
          </View>

          <View style={styles.area}>
            {view === 'days' && (
              <>
                <View style={styles.week}>
                  {WEEK_DAYS.map(name => <Text key={name} style={styles.weekDay}>{name}</Text>)}
                </View>
                {monthGrid(shown.year, shown.month).map(week => (
                  <View key={week.find(Boolean)} style={styles.week}>
                    {week.map((date, index) => (date === null ? <View key={index} style={styles.day} /> : (
                      <Day key={date} date={date} chosen={date === day} today={date === today} disabled={date < firstDay || date > lastDay} onPress={pickDay} />
                    )))}
                  </View>
                ))}
              </>
            )}
            {view === 'years' && (
              <Years
                first={firstYear} last={lastYear} chosen={shown.year} onPick={year => { setShown({ ...shown, year }); setView('months'); }}
              />
            )}
            {view === 'months' && (
              <View style={styles.grid}>
                {MONTH_NAMES.map((name, month) => (
                  <Cell
                    key={name} label={name.slice(0, 3)} spoken={name} chosen={month === shown.month} width="33.33%"
                    disabled={!isOpen(shown.year, month)}
                    onPress={() => { setShown({ ...shown, month }); setView('days'); }}
                  />
                ))}
              </View>
            )}
          </View>

          {withTime && (
            <View style={styles.time}>
              <Text style={styles.timeLabel}>Time</Text>
              <Wheel key={`hour${timesSet}`} label="Hour" items={HOURS} value={hour} onChange={setHour} />
              <Text style={styles.colon}>:</Text>
              <Wheel key={`minute${timesSet}`} label="Minute" items={MINUTES} value={minute} onChange={setMinute} />
            </View>
          )}
          {withTime && (
            <Text accessibilityLiveRegion="polite" style={styles.later}>{problem || ' '}</Text>
          )}
          <View style={styles.actions}>
            <View style={!withTime && { flex: 1 }}><Button outlined label={withTime ? 'Now' : 'Today'} onPress={pickNow} /></View>
            {withTime && (
              <View style={{ flex: 1 }}>
                <Button oneLine label={`Set ${readable(chosen)}`} disabled={problem !== ''} onPress={() => onPick(chosen)} />
              </View>
            )}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

/** Looks like a list to open, so that nobody has to turn the pages back to 1990. */
function Picker({ label, value, open, onPress }: { label: string; value: string; open: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: open }} onPress={onPress}
      style={[styles.picker, open && styles.pickerOpen]}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 16 }}>{value}</Text>
      <Icon name={open ? 'up' : 'down'} size={18} color={colours.primary} />
    </Pressable>
  );
}

function Arrow({ label, icon, disabled, onPress }: { label: string; icon: 'previous' | 'forward'; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={styles.square}
    >
      <Icon name={icon} size={22} color={disabled ? colours.border : colours.primary} />
    </Pressable>
  );
}

function Day({ date, chosen, today, disabled, onPress }: {
  date: string; chosen: boolean; today: boolean; disabled: boolean; onPress: (date: string) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={readable(date)} accessibilityState={{ selected: chosen, disabled }}
      disabled={disabled} onPress={() => onPress(date)} style={styles.day}
    >
      {/* A new view for the chosen day: Android draws a square when only the colour of the old one changes. */}
      <View key={String(chosen)} style={[styles.circle, today && styles.today, chosen && styles.chosen]}>
        <Text style={[{ fontSize: 16 }, disabled && { color: colours.border }, today && styles.todayText, chosen && styles.chosenText]}>
          {Number(date.slice(8))}
        </Text>
      </View>
    </Pressable>
  );
}

function Cell({ label, spoken = label, chosen, disabled = false, width, onPress }: {
  label: string; spoken?: string; chosen: boolean; disabled?: boolean; width: '25%' | '33.33%'; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ selected: chosen, disabled }} disabled={disabled}
      onPress={onPress} style={[styles.cell, { width }]}
    >
      <View style={[styles.pill, chosen && styles.chosen]}>
        <Text style={[{ fontSize: 16 }, disabled && { color: colours.border }, chosen && styles.chosenText]}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** The newest year is at the top. The list opens at the chosen year. */
function Years({ first, last, chosen, onPick }: {
  first: number; last: number; chosen: number; onPick: (year: number) => void;
}) {
  const years = Array.from({ length: Math.max(1, last - first + 1) }, (_, i) => last - i);
  const row = Math.floor((last - Math.max(chosen, first)) / YEARS_IN_ROW);
  return (
    <FlatList
      data={years} numColumns={YEARS_IN_ROW} keyExtractor={String} initialScrollIndex={Math.max(0, row - 2)}
      getItemLayout={(_, index) => ({ length: CELL, offset: CELL * index, index })}
      renderItem={({ item }) => <Cell label={String(item)} chosen={item === chosen} width="25%" onPress={() => onPick(item)} />}
    />
  );
}

/**
 * Turns with a finger. A tap on a number takes it too. The wheel keeps its own place: a late redraw must not pull it
 * back while it still turns. To start it at another number, give it a new key.
 */
function Wheel({ label, items, value, onChange }: { label: string; items: number[]; value: number; onChange: (value: number) => void }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const at = useRef(value);
  const turnTo = (item: number, animated = true) => scroll.current?.scrollTo({ y: item * ROW, animated });
  const read = (y: number) => {
    const next = Math.min(items.length - 1, Math.max(0, Math.round(y / ROW)));
    if (next !== at.current) {
      at.current = next;
      onChange(next);
    }
  };
  const step = (by: number) => turnTo((at.current + by + items.length) % items.length, false);
  return (
    <View
      style={styles.wheel} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: two(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <View style={styles.window} />
      <ScrollView
        ref={scroll} showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" scrollEventThrottle={16}
        contentContainerStyle={{ paddingVertical: ROW }} onLayout={() => turnTo(at.current, false)}
        onScroll={({ nativeEvent }) => read(nativeEvent.contentOffset.y)}
      >
        {items.map(item => (
          <Pressable key={item} accessible={false} style={styles.wheelRow} onPress={() => turnTo(item)}>
            <Text style={[styles.wheelText, item === value && styles.wheelChosen]}>{two(item)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const ROW = 40;
const CELL = 48;
const DAY = 44;

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(16, 24, 40, 0.45)' },
  sheet: {
    backgroundColor: colours.surface, borderTopLeftRadius: corner * 2, borderTopRightRadius: corner * 2, paddingHorizontal: space.medium,
    paddingBottom: space.medium, width: '100%', maxWidth: 480, alignSelf: 'center',
  },
  bar: { flexDirection: 'row', alignItems: 'center', paddingTop: space.small },
  title: { fontFamily: fonts.medium, fontSize: 15, color: colours.textMuted },
  limit: { fontSize: 13, lineHeight: 18, color: colours.textMuted },
  square: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  month: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.small },
  pickers: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.small },
  picker: {
    minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1,
    borderColor: colours.border, borderRadius: corner,
  },
  pickerOpen: { borderColor: colours.primary, backgroundColor: colours.primarySoft },
  // Six weeks and the names of the days, so that the sheet does not jump from month to month.
  area: { height: DAY * 6 + 28 },
  week: { flexDirection: 'row' },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 28, color: colours.textMuted },
  day: { flex: 1, height: DAY, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: colours.primary },
  todayText: { color: colours.primary, fontFamily: fonts.medium },
  chosen: { backgroundColor: colours.primary },
  chosenText: { color: colours.surface, fontFamily: fonts.bold },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { height: CELL, alignItems: 'center', justifyContent: 'center' },
  pill: { minWidth: 64, height: 40, borderRadius: corner, alignItems: 'center', justifyContent: 'center' },
  time: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.small, borderTopWidth: 1,
    borderTopColor: colours.border, paddingTop: space.small,
  },
  timeLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 16 },
  colon: { fontFamily: fonts.bold, fontSize: 20 },
  wheel: { width: 80, height: ROW * 3 },
  window: { position: 'absolute', top: ROW, left: 0, right: 0, height: ROW, borderRadius: corner, backgroundColor: colours.primarySoft },
  wheelRow: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelText: { fontSize: 18, lineHeight: 26, color: colours.textMuted },
  wheelChosen: { color: colours.primary, fontFamily: fonts.bold, fontSize: 20 },
  // Always there, so that the wheels do not move under the finger when the message comes.
  later: { color: colours.danger, fontSize: 14, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 12, paddingTop: 12 },
});
