import React, { useEffect, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { apiFetch, ApiError } from '../lib/api';
import { Button, Chip, Group, GroupLabel } from '../components/ui/Kit';
import { AccountChips, FieldRow, InlineError } from './LoanDetailScreen';

// Mirrors lib/types.ts's InvestmentType (web app).
type InvestmentType =
  | 'stock'
  | 'mutual_fund'
  | 'gold'
  | 'crypto'
  | 'real_estate'
  | 'other';

const TYPES: { value: InvestmentType; label: string }[] = [
  { value: 'stock', label: 'Stock' },
  { value: 'mutual_fund', label: 'Mutual fund' },
  { value: 'gold', label: 'Gold' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'other', label: 'Other' },
];

interface AccountOption {
  id: string;
  name: string;
}

export function NewInvestmentScreen({ navigation }: { navigation: any }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<InvestmentType>('stock');
  const [quantity, setQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('');
  const [investedTotal, setInvestedTotal] = useState('');
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ accounts: AccountOption[] }>('/api/nl/context')
      .then(res => setAccounts(res.accounts))
      .catch(() => {
        // Account is optional — the picker just stays at "Not sure".
      });
  }, []);

  const canSubmit = name.trim().length > 0 && investedTotal.trim().length > 0;

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch<{ id: string }>('/api/investments', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          type,
          quantity: quantity.trim() || undefined,
          quantityUnit: quantityUnit.trim() || undefined,
          investedTotal: investedTotal.trim(),
          accountId: accountId ?? undefined,
        }),
      });
      navigation.goBack();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <GroupLabel>Type</GroupLabel>
      <View className="flex-row flex-wrap gap-2 px-4">
        {TYPES.map(t => (
          <Chip
            key={t.value}
            label={t.label}
            selected={type === t.value}
            onPress={() => setType(t.value)}
          />
        ))}
      </View>

      <GroupLabel>Details</GroupLabel>
      <Group>
        <FieldRow
          first
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="HUBCO, gold, plot…"
        />
        <FieldRow
          label="Amount invested"
          value={investedTotal}
          onChangeText={setInvestedTotal}
          keyboardType="decimal-pad"
          placeholder="Rs 0"
        />
      </Group>

      <GroupLabel>Quantity (optional)</GroupLabel>
      <Group>
        <FieldRow
          first
          label="Quantity"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <FieldRow
          label="Unit"
          value={quantityUnit}
          onChangeText={setQuantityUnit}
          placeholder="shares"
        />
      </Group>

      <GroupLabel>From account (optional)</GroupLabel>
      <AccountChips
        accounts={accounts}
        selected={accountId}
        onSelect={setAccountId}
      />

      {error ? <InlineError>{error}</InlineError> : null}

      <Button
        className="mx-4 mt-8"
        title="Add investment"
        busy={submitting}
        disabled={!canSubmit}
        onPress={submit}
      />
    </ScrollView>
  );
}
