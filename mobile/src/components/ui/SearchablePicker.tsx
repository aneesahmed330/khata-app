import React, { useMemo, useState } from 'react';
import { View, FlatList, Modal } from 'react-native';
import { TextInput } from './AppTextInput';
import { AppText as Text } from './AppText';
import { Check } from 'lucide-react-native';
import { AnimatedPressable } from '../AnimatedPressable';
import { PLACEHOLDER, tint } from '../../lib/colors';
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
        <View className="mt-auto max-h-[75%] rounded-t-[14px] bg-surface pb-6 pt-2 dark:bg-surface-dark">
          <View className="mb-1 h-[5px] w-9 self-center rounded-full bg-fill dark:bg-fill-dark" />
          <Text className="px-5 py-3 text-[13px] font-medium text-secondary dark:text-secondary-dark">
            {title}
          </Text>
          {options.length > 6 ? (
            <View className="mx-4 mb-2 rounded-[10px] bg-fill px-3 py-2 dark:bg-fill-dark">
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search…"
                placeholderTextColor={PLACEHOLDER}
                autoCapitalize="none"
                className="text-[17px] text-label dark:text-label-dark"
              />
            </View>
          ) : null}
          <FlatList
            data={rows}
            keyExtractor={o => o.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text className="px-6 py-8 text-center text-[15px] text-secondary dark:text-secondary-dark">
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
                  className="flex-row items-center gap-2 px-5 py-3 active:bg-fill dark:active:bg-fill-dark"
                >
                  <View className="min-w-0 flex-1">
                    <Text
                      className="text-[17px] text-label dark:text-label-dark"
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {item.meta ? (
                      <Text
                        className="text-[13px] text-secondary dark:text-secondary-dark"
                        numberOfLines={1}
                      >
                        {item.meta}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? (
                    <Check size={18} color={tint(isDark)} strokeWidth={1.75} />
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
