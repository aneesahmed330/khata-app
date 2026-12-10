import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { TextInput } from '../components/ui/AppTextInput';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { IconPicker, type IconValue } from '../components/IconPicker';
import { apiFetch, ApiError } from '../lib/api';
import { PLACEHOLDER, tint } from '../lib/colors';
import { useAppearance } from '../lib/appearance';
import {
  Button,
  Group,
  GroupFooter,
  GroupLabel,
  Row,
  Segmented,
  defaultCategorySpec,
  useIsDark,
} from '../components/ui/Kit';
import type { Category, CategoryType } from './CategoriesScreen';

const TYPE_OPTIONS: Array<{ value: CategoryType; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];

function ErrorFooter({ children }: { children: React.ReactNode }) {
  return (
    <Text className="px-5 pt-1.5 text-[13px] leading-[18px] text-negative dark:text-negative-dark">
      {children}
    </Text>
  );
}

const message = (err: unknown) =>
  err instanceof ApiError ? err.message : "Couldn't reach the server.";

export function CategoryEditScreen({ route, navigation }: any) {
  const params: { id?: string; type?: CategoryType; parentId?: string } =
    route.params ?? {};
  const id = params.id;
  const isDark = useIsDark();
  const { refresh } = useAppearance();

  const [all, setAll] = useState<Category[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(params.type ?? 'expense');
  const [parentId, setParentId] = useState<string | null>(
    params.parentId ?? null,
  );
  const [look, setLook] = useState<IconValue>({ icon: null, color: null });
  const [parentOpen, setParentOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{
    from: 'save' | 'delete';
    text: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch<{ categories: Category[] }>('/api/categories');
      setAll(res.categories);
      const self = id ? res.categories.find(c => c.id === id) : undefined;
      if (id && !self) {
        setLoadError('This category no longer exists.');
        return;
      }
      if (self) {
        setName(self.name);
        setType(self.type);
        setParentId(self.parentId);
        setLook({ icon: self.icon, color: self.color });
      }
    } catch (err) {
      setLoadError(message(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const self = id ? all?.find(c => c.id === id) : undefined;
  const hasChildren = !!id && !!all?.some(c => c.parentId === id);
  const parents = (all ?? [])
    .filter(c => c.type === type && !c.parentId && c.id !== id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const parentName = parents.find(p => p.id === parentId)?.name;
  const valid = !!all && !!name.trim() && (!id || !!self);

  const save = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await apiFetch(`/api/categories/${id}`, {
          method: 'POST',
          body: JSON.stringify({
            action: 'update',
            name: name.trim(),
            parentId,
            icon: look.icon,
            color: look.color,
          }),
        });
      } else {
        await apiFetch('/api/categories', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            type,
            ...(parentId ? { parentId } : {}),
            ...(look.icon ? { icon: look.icon } : {}),
            ...(look.color ? { color: look.color } : {}),
          }),
        });
      }
      await refresh();
      navigation.goBack();
    } catch (err) {
      setError({ from: 'save', text: message(err) });
      setBusy(false);
    }
  }, [id, name, parentId, look, type, refresh, navigation]);

  async function doDelete() {
    setConfirmDelete(false);
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/categories/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'delete' }),
      });
      await refresh();
      navigation.goBack();
    } catch (err) {
      setError({ from: 'delete', text: message(err) });
      setBusy(false);
    }
  }

  useLayoutEffect(() => {
    const t = tint(isDark);
    const canSave = valid && !busy;
    navigation.setOptions({
      title: id ? 'Edit category' : 'New category',
      headerLeft: () => (
        <AnimatedPressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Text className="text-[17px]" style={{ color: t }}>
            Cancel
          </Text>
        </AnimatedPressable>
      ),
      headerRight: () =>
        busy ? (
          <ActivityIndicator color={t} />
        ) : (
          <AnimatedPressable
            onPress={save}
            disabled={!canSave}
            hitSlop={10}
            className={canSave ? '' : 'opacity-40'}
          >
            <Text className="text-[17px] font-semibold" style={{ color: t }}>
              Save
            </Text>
          </AnimatedPressable>
        ),
    });
  }, [navigation, isDark, id, valid, busy, save]);

  if (!all && !loadError) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped dark:bg-grouped-dark">
        <ActivityIndicator color={tint(isDark)} />
      </View>
    );
  }

  if (loadError) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {loadError}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <GroupLabel>Name</GroupLabel>
        <Group>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Category name"
            placeholderTextColor={PLACEHOLDER}
            autoFocus={!id}
            maxLength={40}
            returnKeyType="done"
            className="h-[50px] px-4 py-0 text-[17px] text-label dark:text-label-dark"
          />
        </Group>
        {error?.from === 'save' ? <ErrorFooter>{error.text}</ErrorFooter> : null}

        {!id ? (
          <>
            <GroupLabel>Type</GroupLabel>
            <Segmented
              className="mx-4"
              options={TYPE_OPTIONS}
              value={type}
              onChange={t => {
                setType(t);
                setParentId(null);
              }}
            />
          </>
        ) : null}

        {!hasChildren ? (
          <>
            <GroupLabel>Parent</GroupLabel>
            <Group>
              <Row
                first
                minHeight={50}
                title="Parent"
                value={parentName ?? 'None'}
                valueClassName="text-secondary dark:text-secondary-dark"
                chevron
                onPress={() => setParentOpen(o => !o)}
              />
              {parentOpen
                ? [{ id: null, name: 'None (top level)' }, ...parents].map(
                    p => (
                      <Row
                        key={p.id ?? 'none'}
                        minHeight={46}
                        title={p.name}
                        onPress={() => {
                          setParentId(p.id);
                          setParentOpen(false);
                        }}
                        right={
                          p.id === parentId ? (
                            <Check
                              size={20}
                              color={tint(isDark)}
                              strokeWidth={2.5}
                            />
                          ) : null
                        }
                      />
                    ),
                  )
                : null}
            </Group>
            <GroupFooter>
              Subcategories roll up into their parent in budgets and insights.
            </GroupFooter>
          </>
        ) : null}

        <GroupLabel>Icon</GroupLabel>
        <Group>
          <IconPicker
            value={look}
            onChange={setLook}
            fallback={defaultCategorySpec(name)}
          />
        </Group>

        {id ? (
          <Group className="mt-8">
            <Button
              title="Delete category"
              variant="destructive"
              disabled={busy}
              onPress={() => setConfirmDelete(true)}
            />
          </Group>
        ) : null}
        {error?.from === 'delete' ? (
          <ErrorFooter>{error.text}</ErrorFooter>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete ${self?.name ?? 'category'}?`}
        message="This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}
