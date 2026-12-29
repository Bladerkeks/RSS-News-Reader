import { useState } from 'react';
import { parseSourceUrl } from '../../domain/sourceUrl.ts';
import type { Category, Source } from '../../domain/types.ts';
import { Dialog } from './Dialog.tsx';

interface SourceDialogProps {
  /** null = neue Quelle */
  source: Source | null;
  categories: Category[];
  sources: Source[];
  initialCategoryId: string | null;
  onSave: (source: Omit<Source, 'id'>) => void;
  onClose: () => void;
}

const URL_ERRORS = {
  invalid: 'Das ist keine gültige Adresse. Beispiel: beispiel.de',
  reddit: 'Reddit bietet seit November 2026 keine RSS-Feeds mehr an.',
  duplicate: 'Diese Quelle hast du schon.',
};

export function SourceDialog(props: SourceDialogProps) {
  const { source, categories, sources, initialCategoryId, onSave, onClose } = props;
  const [name, setName] = useState(source?.name ?? '');
  const [url, setUrl] = useState(source?.url ?? '');
  const [categoryId, setCategoryId] = useState(initialCategoryId ?? categories[0]?.id ?? '');
  const [error, setError] = useState('');

  const submit = () => {
    const result = parseSourceUrl(
      url,
      sources.filter((entry) => entry.id !== source?.id),
    );
    if (!result.ok) setError(URL_ERRORS[result.reason]);
    else onSave({ url: result.url, name: name.trim() || result.name, categoryId });
  };

  return (
    <Dialog
      title={source ? 'Quelle bearbeiten' : 'Quelle hinzufügen'}
      submitLabel={source ? 'Speichern' : 'Hinzufügen'}
      onSubmit={submit}
      onClose={onClose}
    >
      {source && (
        <>
          <label htmlFor="source-name">Name</label>
          <input
            id="source-name"
            maxLength={40}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </>
      )}
      <label htmlFor="source-url">Website oder Feed-Adresse</label>
      <input
        id="source-url"
        inputMode="url"
        autoComplete="off"
        placeholder="beispiel.de"
        value={url}
        aria-invalid={error !== ''}
        aria-describedby="source-url-error"
        onChange={(event) => {
          setUrl(event.target.value);
          setError('');
        }}
      />
      <p id="source-url-error" className="error" role="alert">
        {error}
      </p>
      <label htmlFor="source-category">Kategorie</label>
      <select
        id="source-category"
        value={categoryId}
        onChange={(event) => setCategoryId(event.target.value)}
      >
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </select>
    </Dialog>
  );
}

interface CategoryNameProps {
  category: Category | null;
  categories: Category[];
  onSave: (name: string) => void;
  onClose: () => void;
}

export function CategoryNameDialog({ category, categories, onSave, onClose }: CategoryNameProps) {
  const [name, setName] = useState(category?.name ?? '');
  const [error, setError] = useState('');

  const submit = () => {
    const trimmed = name.trim();
    const isTaken = categories.some(
      (entry) => entry.id !== category?.id && entry.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (trimmed === '') setError('Bitte einen Namen eingeben.');
    else if (isTaken) setError('Diese Kategorie gibt es schon.');
    else onSave(trimmed);
  };

  return (
    <Dialog
      title={category ? 'Kategorie umbenennen' : 'Neue Kategorie'}
      submitLabel={category ? 'Speichern' : 'Anlegen'}
      onSubmit={submit}
      onClose={onClose}
    >
      <label htmlFor="category-name">Name</label>
      <input
        id="category-name"
        maxLength={24}
        autoComplete="off"
        value={name}
        aria-invalid={error !== ''}
        aria-describedby="category-name-error"
        onChange={(event) => {
          setName(event.target.value);
          setError('');
        }}
      />
      <p id="category-name-error" className="error" role="alert">
        {error}
      </p>
    </Dialog>
  );
}
