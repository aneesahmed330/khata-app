import React, { useMemo, useState } from 'react';
import { View, TextInput, FlatList, Modal } from 'react-native';
import { AppText as Text } from './AppText';
import { Check } from 'lucide-react-native';
import { AnimatedPressable } from '../AnimatedPressable';
import { PRIMARY, placeholder } from '../../lib/colors';
import { useColorScheme } from 'nativewind';

export interface PickerOption {
  id: string;
  label: string;
  meta?: string;
}

// The ONE "pick one from a list" pattern for modal pickers — before this,
// TxnDetailScreen's PickerModal had no search and no selected-state
// indicator, a visibly older pattern than CategoryPicker's inline
// search+list a few screens over. Bottom-sheet + search + a checkmark on
// whichever option is already selected, everywhere a picker is a modal.
export function SearchablePicker({
  visible,
  title,
  options,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      o =>
        o.label.toLowerCase().includes(q) ||
        (o.meta ? o.meta.toLowerCase().includes(q) : false),
    );
  }, [options, query]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <AnimatedPressable className="flex-1 bg-black/40" onPress={onClose}>
        <View className="mt-auto max-h-[75%] rounded-t-2xl bg-white pb-6 pt-2 dark:bg-zinc-900">
          <Text className="px-6 py-3 text-xs font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            {title}
          </Text>
          {options.length > 6 ? (
            <View className="mx-6 mb-2 rounded-lg border border-neutral-200 px-3 py-2 dark:border-zinc-800">
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search…"
                placeholderTextColor={placeholder(isDark)}
                autoCapitalize="none"
                className="text-[15px] text-neutral-900 dark:text-neutral-50"
              />
            </View>
          ) : null}
          <FlatList
            data={rows}
            keyExtractor={o => o.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text className="px-6 py-8 text-center text-[15px] text-neutral-400 dark:text-neutral-500">
                No matches.
              </Text>
            }
            renderItem={({ item }) => {
              const isSelected = item.id === selectedId;
              return (
                <AnimatedPressable
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  className="flex-row items-center gap-2 px-6 py-3.5 active:bg-neutral-50 active:opacity-70 dark:active:bg-zinc-800"
                >
                  <View className="min-w-0 flex-1">
                    <Text
                      className="text-[17px] text-neutral-900 dark:text-neutral-50"
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {item.meta ? (
                      <Text
                        className="text-xs text-neutral-400 dark:text-neutral-500"
                        numberOfLines={1}
                      >
                        {item.meta}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? (
                    <Check size={18} color={PRIMARY} strokeWidth={2.5} />
                  ) : null}
                </AnimatedPressable>
              );
            }}
          />
        </View>
      </AnimatedPressable>
    </Modal>
  );
}
