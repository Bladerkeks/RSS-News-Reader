import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../../state/appState.ts';
import { ALL_NEWS, unreadBySource } from '../../state/selectors.ts';
import type { Scope } from '../../state/selectors.ts';
import { Icon } from './Icon.tsx';

interface Props {
  state: AppState;
  scope: Scope;
  isOpen: boolean;
  isCovered: boolean;
  /** Auf breiten Bildschirmen steht das Menü neben den News statt darüber. */
  isDocked: boolean;
  onSelect: (scope: Scope) => void;
  onAddCategory: () => void;
  onClose: () => void;
}

export function CategoryDrawer(props: Props) {
  const { state, scope, isOpen, isCovered, isDocked, onSelect, onAddCategory, onClose } = props;
  const panel = useRef<HTMLElement>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen || isDocked) return undefined;
    const previous = document.activeElement;
    panel.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [isOpen, isDocked]);

  const unread = unreadBySource(state);
  const total = (sourceIds: string[]) =>
    sourceIds.reduce((sum, id) => sum + (unread.get(id) ?? 0), 0);
  const toggle = (id: string) =>
    setExpandedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );

  return (
    <div
      className={`drawer ${isDocked ? 'docked' : 'overlay'} ${isOpen ? 'open' : ''}`}
      inert={!isOpen || isCovered}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <nav ref={panel} className="drawer-panel" aria-label="Kategorien">
        <div className="drawer-head">
          <h2>Kategorien</h2>
          {!isDocked && (
            <button
              type="button"
              className="icon-button"
              aria-label="Kategorien einklappen"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className="drawer-list">
          <button
            type="button"
            className="drawer-item all"
            aria-current={scope.categoryId === null ? 'true' : undefined}
            onClick={() => onSelect(ALL_NEWS)}
          >
            <span>Alle News</span>
            <small>{total(state.sources.map((source) => source.id))}</small>
          </button>
          {state.categories.map((category) => {
            const sources = state.sources.filter((source) => source.categoryId === category.id);
            const isExpanded = expandedIds.includes(category.id);
            const isActive = scope.categoryId === category.id && scope.sourceId === null;
            return (
              <div key={category.id}>
                <div className="drawer-row">
                  <button
                    type="button"
                    className={isExpanded ? 'icon-button toggle expanded' : 'icon-button toggle'}
                    aria-expanded={isExpanded}
                    aria-label={`Quellen von ${category.name}`}
                    onClick={() => toggle(category.id)}
                  >
                    <Icon name="chevron" size={20} />
                  </button>
                  <button
                    type="button"
                    className="drawer-item"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => onSelect({ categoryId: category.id, sourceId: null })}
                  >
                    <span>{category.name}</span>
                    <small>{total(sources.map((source) => source.id))}</small>
                  </button>
                </div>
                {isExpanded && (
                  <div className="drawer-sources">
                    {sources.map((source) => (
                      <button
                        key={source.id}
                        type="button"
                        className="drawer-item"
                        aria-current={scope.sourceId === source.id ? 'true' : undefined}
                        onClick={() => onSelect({ categoryId: category.id, sourceId: source.id })}
                      >
                        <span>{source.name}</span>
                        <small>{total([source.id])}</small>
                      </button>
                    ))}
                    {sources.length === 0 && <p className="note">Noch keine Quellen</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" className="text-button" onClick={onAddCategory}>
          <Icon name="plus" size={18} /> Neue Kategorie
        </button>
      </nav>
    </div>
  );
}
