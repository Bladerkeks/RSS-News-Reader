/** compact = Handy, medium = Tablet hochkant, expanded = Tablet quer */
export type Layout = 'compact' | 'medium' | 'expanded';

/** Grenzen nach den Android-Fensterklassen (dp). */
export function layoutForWidth(width: number): Layout {
  if (width < 600) return 'compact';
  return width < 840 ? 'medium' : 'expanded';
}
