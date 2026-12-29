import { useRef, useState } from 'react';
import type { Article, Category, Source } from '../../domain/types.ts';
import { formatAge } from '../format.ts';
import { useIsClamped } from '../hooks/useIsClamped.ts';
import { useSwipe } from '../hooks/useSwipe.ts';
import type { SwipeDirection } from '../hooks/useSwipe.ts';
import { Icon } from './Icon.tsx';

const BOTH: readonly SwipeDirection[] = ['left', 'right'];
const LEFT_ONLY: readonly SwipeDirection[] = ['left'];

interface Props {
  article: Article;
  source: Source;
  /** Nur gesetzt, wenn die Liste mehrere Kategorien mischt. */
  category: Category | undefined;
  isRead: boolean;
  isSaved: boolean;
  /** In der Leseliste entfernt ein Swipe nach links, ohne die News abzuwerten. */
  mode: 'feed' | 'saved';
  now: number;
  onOpen: () => void;
  onSwipe: (direction: SwipeDirection) => void;
}

export function ArticleCard(props: Props) {
  const { article, source, category, isRead, isSaved, mode, now, onOpen, onSwipe } = props;
  const card = useRef<HTMLElement>(null);
  const summary = useRef<HTMLSpanElement>(null);
  const isClamped = useIsClamped(summary, article.summary);
  const [isExpanded, setIsExpanded] = useState(false);
  const canSave = mode === 'feed' && !isSaved;
  const { swipe, handlers } = useSwipe(card, canSave ? BOTH : LEFT_ONLY, onSwipe);
  const leftLabel = mode === 'saved' ? 'Entfernen' : 'Nicht interessant';

  return (
    <li className={isExpanded ? 'swipe expanded' : 'swipe'} data-article={article.id}>
      <span className="swipe-hint save">
        <Icon name="bookmark" /> Leseliste
      </span>
      <span className="swipe-hint skip">
        {leftLabel} <Icon name="close" />
      </span>
      <article ref={card} className={isRead ? 'card read' : 'card'} {...handlers}>
        <button type="button" className="card-main" onClick={onOpen}>
          <span className="card-text">
            <span className="meta">
              {source.name}
              {category && ` · ${category.name}`} · {formatAge(article.publishedAt, now)}
              {isRead && ' · gelesen'}
              {mode === 'feed' && isSaved && ' · in Leseliste'}
            </span>
            <strong>{article.title}</strong>
            <span ref={summary} className="summary">
              {article.summary}
            </span>
          </span>
        </button>
        <span className="card-actions">
          {(isClamped || isExpanded) && (
            <button
              type="button"
              className="more"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? 'Weniger' : 'Mehr lesen'}: ${article.title}`}
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? 'Weniger' : 'Mehr lesen'}
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={`${leftLabel}: ${article.title}`}
            onClick={() => swipe('left')}
          >
            <Icon name="close" size={20} />
          </button>
          {canSave && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Zur Leseliste: ${article.title}`}
              onClick={() => swipe('right')}
            >
              <Icon name="bookmark" size={20} />
            </button>
          )}
        </span>
      </article>
    </li>
  );
}
