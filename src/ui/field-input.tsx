import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { readable } from '../forms/shared/dates';
import type { Choice, Field } from '../forms/shared/types';
import type { Earliest } from '../forms/shared/engine';
import { ChoiceSheet } from './choice-sheet';
import { DateSheet } from './date-sheet';
import { Icon } from './icon';
import { FormField, formBox, Text } from './parts';
import { colours, corner, fonts, space, touch } from './theme';

interface Props {
  field: Field;
  value: string;
  /** What to show for the value, when the list does not have it any more. */
  name: string;
  choices: Choice[];
  /** What a list with no choices says. */
  emptyText: string;
  /** For a date: the calendar starts here. */
  earliest?: Earliest;
  required: boolean;
  error?: string;
  onChange: (value: string, choice?: Choice) => void;
}

export function FieldInput(props: Props) {
  const { field, value, error, onChange } = props;
  const label = field.label + (props.required ? ' *' : '');
  if (field.type === 'choice') {
    // A short fixed list is quicker to answer when every choice is on the page.
    return typeof field.choices === 'string' ? <ListInput {...props} label={label} /> : <Buttons {...props} label={label} />;
  }
  if (field.type === 'choices') {
    return <Ticks {...props} label={label} />;
  }
  if (field.type === 'tick') {
    return <Tick label={label} ticked={value === 'yes'} onPress={() => onChange(value === 'yes' ? 'no' : 'yes')} />;
  }
  if (field.type === 'date' || field.type === 'datetime') {
    return <DateInput {...props} label={label} />;
  }
  return (
    <FormField
      label={field.unit ? `${label} (${field.unit})` : label} value={value} onChangeText={text => onChange(text)} error={error}
      keyboardType={field.type === 'number' ? 'number-pad' : field.type === 'decimal' ? 'decimal-pad' : field.type === 'phone' ? 'phone-pad' : 'default'}
      maxLength={field.type === 'number' ? 3 : undefined} autoCorrect={false}
    />
  );
}

/** An answer that this user cannot change here. */
export function FieldText({ field, value, name, choices }: Pick<Props, 'field' | 'value' | 'name' | 'choices'>) {
  const text = field.type === 'choice' ? choices.find(choice => choice.value === value)?.label ?? (name || value)
    : field.type === 'choices' ? value.split(',').join(', ')
    : field.type === 'tick' ? (value === 'yes' ? 'Yes' : 'No')
      : field.type === 'date' || field.type === 'datetime' ? readable(value) : value;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ fontSize: 14, color: colours.textMuted }}>{field.label}</Text>
      <Text style={{ fontSize: 16 }}>{field.unit && /^\d/.test(text) ? `${text} ${field.unit}` : text}</Text>
    </View>
  );
}

type Labelled = Props & { label: string };

function Frame({ label, error, children }: { label?: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label !== undefined && <Text style={styles.label}>{label}</Text>}
      {children}
      {error !== undefined && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

function Box({ label, shownLabel, text, hint, icon, error, onPress, onClear }: {
  label: string; shownLabel: string; text: string; hint: string; icon: 'down' | 'calendar'; error?: string;
  onPress: () => void; onClear?: () => void;
}) {
  return (
    <View style={[formBox.box, error !== undefined && { borderColor: colours.danger }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${text || hint}`} onPress={onPress} style={styles.open}>
        <View style={{ flex: 1 }}>
          <Text style={text ? styles.small : formBox.emptyLabel}>{shownLabel}</Text>
          {text !== '' && <Text style={{ fontSize: 16 }}>{text}</Text>}
        </View>
        {!onClear && <Icon name={icon} size={20} color={colours.primary} />}
      </Pressable>
      {onClear && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={onClear} style={styles.clear}>
          <Icon name="close" size={20} color={colours.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

function ListInput({ field, label, value, name, choices, emptyText, required, error, onChange }: Labelled) {
  const [open, setOpen] = useState(false);
  const text = choices.find(choice => choice.value === value)?.label ?? (value ? name || value : '');
  return (
    <Frame error={error}>
      <Box label={field.label} shownLabel={label} text={text} hint="Choose" icon="down" error={error} onPress={() => setOpen(true)} />
      {open && (
        <ChoiceSheet
          title={field.label} choices={choices} emptyText={emptyText} value={value} canType={field.canType ?? false} canClear={!required || !!field.resultOnly}
          onClose={() => setOpen(false)}
          onPick={(picked, choice) => { setOpen(false); onChange(picked, choice); }}
        />
      )}
    </Frame>
  );
}

function Buttons({ field, label, value, choices, required, error, onChange }: Labelled) {
  // A lab answer picked by mistake makes its section needed, so it can always be taken back.
  const canClear = !required || !!field.resultOnly;
  const pick = (choice: Choice) => onChange(choice.value === value && canClear ? '' : choice.value, choice);
  if (choices.every(choice => choice.label.length <= 12)) {
    return <Switch label={label} value={value} choices={choices} error={error} onPick={pick} />;
  }
  return (
    <Frame label={label} error={error}>
      <View accessibilityRole="radiogroup">
        {choices.map(choice => {
          const chosen = choice.value === value;
          return (
            <Pressable
              key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: chosen }}
              accessibilityLabel={`${label.replace(' *', '')}: ${choice.label}`}
              onPress={() => pick(choice)}
              style={styles.choice}
            >
              <Icon
                name={chosen ? 'chosen' : 'notChosen'} filled={chosen} size={24}
                color={chosen ? colours.primary : error !== undefined ? colours.danger : colours.textMuted}
              />
              <Text style={[{ flex: 1, fontSize: 16 }, chosen && { fontFamily: fonts.medium }]}>{choice.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Frame>
  );
}

/** Short answers side by side. No part is filled until the user answers. */
function Switch({ label, value, choices, error, onPick }: {
  label: string; value: string; choices: Choice[]; error?: string; onPick: (choice: Choice) => void;
}) {
  // Two answers fit beside the question.
  const beside = choices.length === 2;
  return (
    <Frame error={error}>
      <View style={[styles.question, beside && styles.beside, error !== undefined && { borderColor: colours.danger }]}>
        <Text style={[{ fontSize: beside ? 16 : 14, color: colours.label }, beside && { flex: 1 }]}>{label}</Text>
        <View accessibilityRole="radiogroup" style={[styles.track, !beside && { alignSelf: 'flex-start' }]}>
          {choices.map((choice, index) => {
            const chosen = choice.value === value;
            const divided = index > 0 && !chosen && choices[index - 1].value !== value;
            return (
              <Pressable
                key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: chosen }} hitSlop={3}
                accessibilityLabel={`${label.replace(' *', '')}: ${choice.label}`} onPress={() => onPick(choice)}
                style={[styles.part, chosen && { backgroundColor: colours.primary }]}
              >
                {divided && <View style={styles.divider} />}
                <Text style={[{ fontFamily: fonts.medium }, chosen && { color: colours.surface }]}>{choice.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Frame>
  );
}

/** Takes more than one answer. */
function Ticks({ label, value, choices, error, onChange }: Labelled) {
  const ticked = value === '' ? [] : value.split(',');
  const toggle = (one: string) => {
    const next = ticked.includes(one) ? ticked.filter(other => other !== one) : [...ticked, one];
    // The order of the list, as the web form sends it.
    const place = (item: string) => choices.findIndex(choice => choice.value === item);
    onChange(next.sort((a, b) => place(a) - place(b)).join());
  };
  return (
    <Frame label={label} error={error}>
      <View>
        {choices.map(choice => {
          const isTicked = ticked.includes(choice.value);
          return (
            <Pressable
              key={choice.value} accessibilityRole="checkbox" accessibilityState={{ checked: isTicked }}
              accessibilityLabel={`${label}: ${choice.label}`} onPress={() => toggle(choice.value)}
              style={styles.choice}
            >
              <Icon name={isTicked ? 'ticked' : 'notTicked'} filled={isTicked} size={24} color={isTicked ? colours.primary : colours.textMuted} />
              <Text style={[{ flex: 1, fontSize: 16 }, isTicked && { fontFamily: fonts.medium }]}>{choice.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Frame>
  );
}

function Tick({ label, ticked, onPress }: { label: string; ticked: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={label} onPress={onPress}
      style={styles.tick}
    >
      <Icon name={ticked ? 'ticked' : 'notTicked'} filled={ticked} size={24} color={ticked ? colours.primary : colours.textMuted} />
      <Text style={{ fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

function DateInput({ field, label, value, error, earliest, onChange }: Labelled) {
  const [open, setOpen] = useState(false);
  const withTime = field.type === 'datetime';
  return (
    <Frame error={error}>
      <Box
        label={field.label} shownLabel={label} text={value ? readable(value) : ''} hint={withTime ? 'Choose a date and time' : 'Choose a date'}
        icon="calendar" error={error} onPress={() => setOpen(true)} onClear={value ? () => onChange('') : undefined}
      />
      {open && (
        <DateSheet
          title={field.label} value={value} withTime={withTime} yearFirst={field.key === 'patientDob'} earliest={earliest}
          onClose={() => setOpen(false)}
          onPick={picked => { setOpen(false); onChange(picked); }}
        />
      )}
    </Frame>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, color: colours.label, marginTop: 4 },
  small: { fontSize: 13, lineHeight: 18, color: colours.textMuted },
  error: { color: colours.danger, fontSize: 13, marginTop: 4 },
  open: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.small, paddingVertical: 6 },
  clear: { width: touch, height: touch, marginRight: -14, alignItems: 'center', justifyContent: 'center' },
  choice: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.small },
  question: { gap: 6, paddingTop: 6, paddingBottom: 10, borderBottomWidth: 1, borderColor: colours.line },
  beside: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  // Each part takes the width of its word. One that does not fit goes to the next line.
  track: {
    flexDirection: 'row', flexWrap: 'wrap', padding: 3, borderRadius: corner + 2, backgroundColor: colours.track,
  },
  part: {
    minHeight: touch - 6, minWidth: 56, flexShrink: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: corner,
  },
  divider: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 1, backgroundColor: colours.line },
  tick: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.small, marginBottom: space.small },
});
