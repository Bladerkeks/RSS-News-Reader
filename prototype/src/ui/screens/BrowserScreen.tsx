import { useEffect, useRef } from 'react';
import type { Article, Source } from '../../domain/types.ts';
import { Icon } from '../components/Icon.tsx';

interface Props {
  article: Article;
  source: Source;
  isSaved: boolean;
  onSave: () => void;
  onClose: () => void;
}

/** Platzhalter für den Browser innerhalb der App (Android: Custom Tabs). */
export function BrowserScreen({ article, source, isSaved, onSave, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => closeButton.current?.focus(), []);

  return (
    <div
      className="browser"
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <header className="bar">
        <button
          ref={closeButton}
          type="button"
          className="icon-button"
          aria-label="Zurück zu den News"
          onClick={onClose}
        >
          <Icon name="back" />
        </button>
        <span className="address">{article.url.replace(/^https?:\/\//, '')}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={isSaved ? 'Schon in der Leseliste' : 'Zur Leseliste hinzufügen'}
          disabled={isSaved}
          onClick={onSave}
        >
          <Icon name={isSaved ? 'check' : 'bookmark'} />
        </button>
      </header>
      <main className="scroll-area page">
        <p className="meta">{source.name}</p>
        <h1>{article.title}</h1>
        <p className="lead">{article.summary}</p>
        <p className="note">In der fertigen App öffnet sich hier die echte Seite der Quelle.</p>
      </main>
    </div>
  );
}
