import React, { useEffect, useState } from 'react';
import { View, TextInput } from 'react-native';
import { AppText as Text } from './ui/AppText';
import { Plus } from 'lucide-react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';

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
  const { color } = useAccent();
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
    <View className="gap-2">
      <View className="flex-row flex-wrap gap-1.5">
        {allTags.map(tag => {
          const isSelected = selected.some(t => t.id === tag.id);
          return (
            <AnimatedPressable
              key={tag.id}
              onPress={() => toggle(tag)}
              style={
                isSelected
                  ? { borderColor: color, backgroundColor: color }
                  : undefined
              }
              className={`rounded-full border px-3 py-1.5 active:opacity-80 ${
                isSelected
                  ? ''
                  : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
              }`}
            >
              <Text
                className={`text-xs ${
                  isSelected
                    ? 'text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                #{tag.name}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>
      <View className="flex-row items-center gap-2">
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addNew}
          placeholder="New tag…"
          placeholderTextColor="#a3a3a3"
          maxLength={30}
          className="flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
        />
        <AnimatedPressable
          onPress={addNew}
          disabled={adding || !input.trim()}
          style={{ backgroundColor: color }}
          className="items-center justify-center rounded-lg p-2 active:opacity-80 disabled:opacity-40"
        >
          <Plus size={16} color="#fff" />
        </AnimatedPressable>
      </View>
      {error ? (
        <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
    </View>
  );
}
