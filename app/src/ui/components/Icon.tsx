import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps } from 'react';
import { useTheme } from '../theme';

export type IconName = ComponentProps<typeof MaterialIcons>['name'];

export function Icon(props: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  return (
    <MaterialIcons name={props.name} size={props.size ?? 24} color={props.color ?? theme.text} />
  );
}
