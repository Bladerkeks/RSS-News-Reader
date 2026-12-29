import { useWindowDimensions } from 'react-native';
import { layoutForWidth } from '../layout';
import type { Layout } from '../layout';

export function useLayout(): { layout: Layout; width: number } {
  const { width } = useWindowDimensions();
  return { layout: layoutForWidth(width), width };
}
