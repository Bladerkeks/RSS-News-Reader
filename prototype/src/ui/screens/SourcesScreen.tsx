import type { Category, Source } from '../../domain/types.ts';
import { Icon } from '../components/Icon.tsx';
import { countLabel } from '../format.ts';

interface Props {
  categories: Category[];
  sources: Source[];
  onAddCategory: () => void;
  onAddSource: (categoryId: string) => void;
  onRename: (category: Category) => void;
  onDeleteCategory: (category: Category) => void;
  onEditSource: (source: Source) => void;
  missingCount: number;
  onAddSuggestions: () => void;
  onDeleteSource: (source: Source) => void;
}

export function SourcesScreen(props: Props) {
  const { categories, sources } = props;
  return (
    <>
      <header className="bar">
        <h1>Quellen</h1>
        <button type="button" className="button small" onClick={props.onAddCategory}>
          Neue Kategorie
        </button>
      </header>
      <main className="scroll-area padded">
        {categories.length === 0 && (
          <div className="empty">
            <h2>Noch keine Kategorien</h2>
            <p>Leg zuerst eine Kategorie an und füg dann Quellen hinzu.</p>
          </div>
        )}
        {categories.map((category) => (
          <section key={category.id} className="panel" aria-label={category.name}>
            <div className="panel-head">
              <h2>{category.name}</h2>
              <button
                type="button"
                className="icon-button"
                aria-label={`${category.name} umbenennen`}
                onClick={() => props.onRename(category)}
              >
                <Icon name="edit" size={20} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`${category.name} löschen`}
                onClick={() => props.onDeleteCategory(category)}
              >
                <Icon name="trash" size={20} />
              </button>
            </div>
            {sources
              .filter((source) => source.categoryId === category.id)
              .map((source) => (
                <div key={source.id} className="row">
                  <span className="row-text">
                    <strong>{source.name}</strong>
                    <small>{source.url.replace(/^https?:\/\//, '')}</small>
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`${source.name} bearbeiten`}
                    onClick={() => props.onEditSource(source)}
                  >
                    <Icon name="edit" size={20} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`${source.name} löschen`}
                    onClick={() => props.onDeleteSource(source)}
                  >
                    <Icon name="trash" size={20} />
                  </button>
                </div>
              ))}
            <button
              type="button"
              className="text-button"
              onClick={() => props.onAddSource(category.id)}
            >
              <Icon name="plus" size={18} /> Quelle hinzufügen
            </button>
          </section>
        ))}
        <section className="panel" aria-label="Vorschläge">
          <h2>Vorschläge</h2>
          <p className="note">
            Kategorien und Quellen aus rss-verzeichnis.de. Was du gelöscht hast, holst du hier
            zurück.
          </p>
          <button
            type="button"
            className="button quiet"
            disabled={props.missingCount === 0}
            onClick={props.onAddSuggestions}
          >
            {props.missingCount === 0
              ? 'Alle Vorschläge vorhanden'
              : `${countLabel(props.missingCount, 'Quelle', 'Quellen')} zurückholen`}
          </button>
        </section>
      </main>
    </>
  );
}
