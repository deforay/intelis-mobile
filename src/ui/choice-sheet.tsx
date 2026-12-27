import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Modal, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { search, searchable } from '../forms/shared/search';
import type { Choice } from '../forms/shared/types';
import { Icon } from './icon';
import { Text } from './parts';
import { colours, corner, fonts, space, touch } from './theme';

const SEARCH_FROM = 8;
/** From here the list does not fit on the page, so the keyboard opens at once. */
const TYPE_FROM = 15;

/** A long list on its own page, with a search box. */
export function ChoiceSheet({ title, choices, emptyText, value, canType, canClear, onPick, onClose }: {
  title: string; choices: Choice[]; emptyText: string; value: string; canType: boolean; canClear: boolean;
  onPick: (value: string, choice?: Choice) => void; onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const input = useRef<TextInputInstance>(null);
  const list = useMemo(() => searchable(choices), [choices]);
  const found = useMemo(() => {
    const matches = search(list, typed);
    const chosen = typed.trim() === '' && matches.length >= TYPE_FROM && !matches[0].group && matches.find(one => one.value === value);
    // In a long list the current answer is easy to see at the top.
    return chosen ? [chosen, ...matches.filter(one => one !== chosen)] : matches;
  }, [list, typed, value]);
  const own = typed.trim();
  const showOwn = canType && own !== '' && !choices.some(choice => choice.label.toLowerCase() === own.toLowerCase());

  // The caller gives a new function on each render. The rows must not draw again for that.
  const pickNow = useRef(onPick);
  pickNow.current = onPick;
  const pick = useCallback((choice: Choice) => pickNow.current(choice.value, choice), []);

  /** The key on the keyboard takes the answer when only one is left. */
  const submit = () => {
    if (own !== '' && found.length === 1 && !showOwn) {
      pick(found[0]);
    } else if (showOwn && found.length === 0) {
      onPick(own);
    }
  };
  // Android ignores the keyboard while the page still moves in, so this asks again until the keyboard is there.
  const isLong = choices.length >= TYPE_FROM;
  useEffect(() => {
    if (!isLong) {
      return;
    }
    let tries = 0;
    const timer = setInterval(() => {
      if (Keyboard.isVisible() || tries++ === 5) {
        clearInterval(timer);
        return;
      }
      input.current?.blur();
      input.current?.focus();
    }, 200);
    return () => clearInterval(timer);
  }, [isLong]);

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colours.surface }}>
          <View style={styles.bar}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
              <Icon name="close" size={24} color={colours.text} />
            </Pressable>
          </View>
          {(canType || choices.length >= SEARCH_FROM) && (
            <View style={styles.search}>
              <Icon name="search" size={20} color={colours.textMuted} />
              <TextInput
                ref={input} value={typed} onChangeText={setTyped} placeholder={canType ? 'Search or type a name' : 'Type to search'}
                accessibilityLabel="Search" placeholderTextColor={colours.textMuted} autoCorrect={false} style={styles.input}
                underlineColorAndroid="transparent" returnKeyType="done" submitBehavior="submit" onSubmitEditing={submit}
              />
              {typed !== '' && (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear Search" onPress={() => setTyped('')} style={styles.clear}>
                  <Icon name="close" size={20} color={colours.textMuted} />
                </Pressable>
              )}
            </View>
          )}
          <FlatList
            data={found} keyExtractor={choice => choice.value} keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag" initialNumToRender={16} maxToRenderPerBatch={16} windowSize={7}
            ListHeaderComponent={(
              <>
                {showOwn && <Row label={`Use "${own}"`} onPress={() => onPick(own)} />}
                {canClear && value !== '' && <Row label="No answer" quiet onPress={() => onPick('')} />}
              </>
            )}
            ListEmptyComponent={showOwn ? undefined : (
              <Text style={styles.empty}>{typed ? 'Nothing found.' : emptyText}</Text>
            )}
            renderItem={({ item, index }) => (
              <>
                {item.group && item.group !== found[index - 1]?.group && <Text accessibilityRole="header" style={styles.group}>{item.group}</Text>}
                <ChoiceRow choice={item} chosen={item.value === value} onPick={pick} />
              </>
            )}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const ChoiceRow = memo(function ChoiceRow({ choice, chosen, onPick }: { choice: Choice; chosen: boolean; onPick: (choice: Choice) => void }) {
  return <Row label={choice.label} chosen={chosen} onPress={() => onPick(choice)} />;
});

function Row({ label, onPress, chosen = false, quiet = false }: {
  label: string; onPress: () => void; chosen?: boolean; quiet?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: chosen }} onPress={onPress}
      style={({ pressed }) => [styles.row, (pressed || chosen) && { backgroundColor: colours.primarySoft }]}
    >
      <Text style={[{ flex: 1, fontSize: 16 }, quiet && { color: colours.textMuted }]}>{label}</Text>
      {chosen && <Icon name="check" size={22} color={colours.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.medium },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  close: { width: touch + 8, height: touch + 8, alignItems: 'center', justifyContent: 'center' },
  search: {
    flexDirection: 'row', alignItems: 'center', minHeight: touch, marginHorizontal: space.medium, marginBottom: space.small,
    paddingLeft: 12, borderWidth: 1, borderColor: colours.border, borderRadius: corner,
  },
  input: { flex: 1, minHeight: touch, paddingHorizontal: 10, fontFamily: fonts.regular, fontSize: 16, color: colours.text },
  clear: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: touch + 4, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.medium, paddingVertical: 10 },
  group: { fontFamily: fonts.bold, fontSize: 14, color: colours.textMuted, paddingHorizontal: space.medium, paddingTop: space.medium },
  empty: { padding: space.medium, color: colours.textMuted },
});
