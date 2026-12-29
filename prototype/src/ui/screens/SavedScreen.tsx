import type { AppState } from '../../state/appState.ts';
import { ArticleCard } from '../components/ArticleCard.tsx';

interface Props {
  state: AppState;
  now: number;
  onOpen: (articleId: string) => void;
  onRemove: (articleId: string) => void;
}

export function SavedScreen({ state, now, onOpen, onRemove }: Props) {
  const saved = state.articles.filter((article) => state.status[article.id] === 'saved');
  return (
    <>
      <header className="bar">
        <h1>Leseliste</h1>
      </header>
      <main className="scroll-area">
        <ul className="list">
          {saved.map((article) => {
            const source = state.sources.find((entry) => entry.id === article.sourceId);
            if (!source) return null;
            return (
              <ArticleCard
                key={article.id}
                article={article}
                source={source}
                category={state.categories.find((entry) => entry.id === source.categoryId)}
                isRead={state.readIds.includes(article.id)}
                isSaved
                mode="saved"
                now={now}
                onOpen={() => onOpen(article.id)}
                onSwipe={() => onRemove(article.id)}
              />
            );
          })}
        </ul>
        {saved.length === 0 && (
          <div className="empty">
            <h2>Noch nichts gemerkt</h2>
            <p>Wisch eine News nach rechts, dann findest du sie hier wieder.</p>
          </div>
        )}
      </main>
    </>
  );
}
