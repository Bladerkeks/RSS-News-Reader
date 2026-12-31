import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { SilentSource } from '../../domain/importReport';
import { parseSourceUrl } from '../../domain/sourceUrl';
import type { Category, Source } from '../../domain/types';
import { useTheme } from '../theme';
import { Chip } from './Controls';
import { Dialog } from './Dialog';

export interface SourceDraft {
  url: string;
  name: string;
  categoryId: string;
}

const URL_ERRORS = {
  invalid: 'Das ist keine gültige Adresse. Beispiel: heise.de oder https://example.org/feed.xml',
  duplicate: 'Diese Quelle gibt es schon.',
  reddit: 'Reddit hat seine RSS-Feeds im November 2026 abgeschaltet.',
};

function Field(props: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'url' | 'default';
  autoFocus?: boolean;
  error?: string | null;
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.textMuted }]}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={theme.textMuted}
        keyboardType={props.keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={props.autoFocus}
        accessibilityLabel={props.label}
        style={[
          styles.input,
          { color: theme.text, borderColor: props.error ? theme.danger : theme.border },
        ]}
      />
      {props.error && (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13 }}>
          {props.error}
        </Text>
      )}
    </View>
  );
}

interface SourceDialogProps {
  source: Source | null;
  categories: Category[];
  sources: Source[];
  initialCategoryId: string | null;
  /** Gibt eine Fehlermeldung zurück, oder null bei Erfolg. */
  onSave: (draft: SourceDraft) => Promise<string | null>;
  onClose: () => void;
}

export function SourceDialog(props: SourceDialogProps) {
  const { source, categories } = props;
  const theme = useTheme();
  const [url, setUrl] = useState(source?.url ?? '');
  const [name, setName] = useState(source?.name ?? '');
  const [categoryId, setCategoryId] = useState(props.initialCategoryId ?? categories[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const others = props.sources.filter((entry) => entry.id !== source?.id);
    const parsed = parseSourceUrl(url, others);
    if (!parsed.ok) return setError(URL_ERRORS[parsed.reason]);
    setError(null);
    setBusy(true);
    const message = await props.onSave({
      url: parsed.url,
      name: name.trim() || parsed.name,
      categoryId,
    });
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <Dialog
      title={source ? 'Quelle bearbeiten' : 'Quelle hinzufügen'}
      submitLabel={source ? 'Speichern' : 'Hinzufügen'}
      busy={busy}
      canSubmit={url.trim() !== '' && categoryId !== ''}
      onSubmit={() => void submit()}
      onClose={props.onClose}
    >
      <Field
        label="Webseite oder Feed-Adresse"
        value={url}
        onChangeText={setUrl}
        placeholder="heise.de"
        keyboardType="url"
        autoFocus={!source}
        error={error}
      />
      <Field
        label="Name (optional)"
        value={name}
        onChangeText={setName}
        placeholder="Wird aus dem Feed übernommen"
      />
      <Text style={[styles.label, { color: theme.textMuted }]}>Kategorie</Text>
      <View style={styles.chips}>
        {categories.map((category) => (
          <Chip
            key={category.id}
            label={category.name}
            isActive={category.id === categoryId}
            onPress={() => setCategoryId(category.id)}
          />
        ))}
      </View>
    </Dialog>
  );
}

export function CategoryNameDialog(props: {
  category: Category | null;
  categories: Category[];
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(props.category?.name ?? '');
  const trimmed = name.trim();
  const isDuplicate = props.categories.some(
    (entry) =>
      entry.id !== props.category?.id && entry.name.toLowerCase() === trimmed.toLowerCase(),
  );
  return (
    <Dialog
      title={props.category ? 'Kategorie umbenennen' : 'Neue Kategorie'}
      canSubmit={trimmed !== '' && !isDuplicate}
      onSubmit={() => props.onSave(trimmed)}
      onClose={props.onClose}
    >
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        autoFocus
        error={isDuplicate ? 'Diese Kategorie gibt es schon.' : null}
      />
    </Dialog>
  );
}

export function ImportReportDialog(props: {
  silent: SilentSource[];
  maxAgeDays: number;
  busy: boolean;
  onRepair: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { maxAgeDays } = props;
  const count = props.silent.length;
  return (
    <Dialog
      title={`${count} ${count === 1 ? 'Quelle' : 'Quellen'} ohne News`}
      submitLabel="Adressen suchen"
      cancelLabel="Schließen"
      busy={props.busy}
      onSubmit={props.onRepair}
      onClose={props.onClose}
    >
      <Text style={[styles.note, { color: theme.textMuted }]}>
        Diese importierten Quellen liefern nichts Aktuelles. Die App kann über ihre Webseiten nach
        neuen Feed-Adressen suchen. Das kann etwas dauern.
      </Text>
      {props.silent.map(({ source, error }) => (
        <View key={source.id} style={styles.silent}>
          <Text style={{ color: theme.text, fontSize: 15 }}>{source.name}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {error ??
              (maxAgeDays === 1
                ? 'Seit über 1 Tag nichts Neues'
                : `Seit über ${maxAgeDays} Tagen nichts Neues`)}
          </Text>
        </View>
      ))}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 14, marginBottom: 12 },
  silent: { paddingVertical: 4 },
  field: { gap: 4, marginBottom: 12 },
  label: { fontSize: 13, marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
});
