import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { TextInput } from './ui/AppTextInput';
import { AppText as Text } from './ui/AppText';
import { Plus } from 'lucide-react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';
import { PLACEHOLDER } from '../lib/colors';

export interface TagOption {
  id: string;
  name: string;
}

// RN port of the tag-assignment gap flagged in expense-tracker: TagDoc/
// tag_ids existed but nothing ever let a user attach one by hand. Multi-select
// chips + a free-text "create or find" input, backed by GET/POST /api/tags.
export function TagPicker({
  selected,
  onChange,
  initialTags = [],
}: {
  selected: TagOption[];
  onChange: (tags: TagOption[]) => void;
  initialTags?: TagOption[];
}) {
  const { color, onTint: onTintColor } = useAccent();
  const [allTags, setAllTags] = useState<TagOption[]>(initialTags);
  const [input, setInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<{ tags: TagOption[] }>('/api/tags');
        setAllTags(prev => {
          const byId = new Map(prev.map(t => [t.id, t] as const));
          data.tags.forEach(t => byId.set(t.id, t));
          return [...byId.values()];
        });
      } catch {
        // Picker still works from initialTags/newly-created ones.
      }
    })();
  }, []);

  function toggle(tag: TagOption) {
    const isSelected = selected.some(t => t.id === tag.id);
    onChange(
      isSelected ? selected.filter(t => t.id !== tag.id) : [...selected, tag],
    );
  }

  async function addNew() {
    const name = input.trim();
    if (!name) return;
    setAdding(true);
    setError(null);
    try {
      const tag = await apiFetch<TagOption & { created: boolean }>(
        '/api/tags',
        { method: 'POST', body: JSON.stringify({ name }) },
      );
      setAllTags(prev =>
        prev.some(t => t.id === tag.id) ? prev : [...prev, tag],
      );
      if (!selected.some(t => t.id === tag.id)) {
        onChange([...selected, { id: tag.id, name: tag.name }]);
      }
      setInput('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add tag.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <View className="gap-3">
      {allTags.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {allTags.map(tag => {
            const isSelected = selected.some(t => t.id === tag.id);
            return (
              <AnimatedPressable
                key={tag.id}
                onPress={() => toggle(tag)}
                accessibilityState={{ selected: isSelected }}
                style={isSelected ? { backgroundColor: color } : undefined}
                hitSlop={{ top: 6, bottom: 6 }}
                className={`h-8 justify-center rounded-full px-3 ${
                  isSelected ? '' : 'bg-fill dark:bg-fill-dark'
                }`}
              >
                <Text
                  className={`text-[15px] ${
                    isSelected
                      ? 'font-medium text-on-tint dark:text-on-tint-dark'
                      : 'text-label dark:text-label-dark'
                  }`}
                >
                  #{tag.name}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      ) : null}
      <View className="flex-row items-center gap-2">
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addNew}
          placeholder="New tag"
          placeholderTextColor={PLACEHOLDER}
          maxLength={30}
          className="h-9 flex-1 rounded-[10px] bg-fill px-3 py-0 text-[17px] text-label dark:bg-fill-dark dark:text-label-dark"
        />
        <AnimatedPressable
          onPress={addNew}
          disabled={adding || !input.trim()}
          accessibilityLabel="Add tag"
          style={{ backgroundColor: color }}
          hitSlop={4}
          className={`h-9 w-9 items-center justify-center rounded-full ${
            adding || !input.trim() ? 'opacity-40' : ''
          }`}
        >
          <Plus size={18} color={onTintColor} strokeWidth={1.75} />
        </AnimatedPressable>
      </View>
      {error ? (
        <Text className="text-[13px] text-negative dark:text-negative-dark">{error}</Text>
      ) : null}
    </View>
  );
}
