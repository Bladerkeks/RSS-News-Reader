import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { useTheme } from '../theme';

export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={4}
      android_ripple={{ color: theme.border, radius: 24, borderless: true }}
      style={[styles.iconButton, props.disabled && styles.disabled]}
    >
      <Icon name={props.icon} color={props.color} />
    </Pressable>
  );
}

export function Chip(props: {
  label: string;
  isActive: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const theme = useTheme();
  const color = props.isActive ? theme.onPrimaryContainer : theme.textMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.isActive }}
      onPress={props.onPress}
      style={[
        styles.chip,
        {
          backgroundColor: props.isActive ? theme.primaryContainer : 'transparent',
          borderColor: props.isActive ? theme.primaryContainer : theme.border,
        },
      ]}
    >
      {props.icon && <Icon name={props.icon} size={16} color={color} />}
      <Text style={{ color, fontSize: 14 }}>{props.label}</Text>
    </Pressable>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'text' | 'danger' | 'tonal';
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const kind = props.kind ?? 'text';
  const background =
    kind === 'primary' ? theme.primary : kind === 'tonal' ? theme.primaryContainer : 'transparent';
  const color =
    kind === 'primary'
      ? theme.onPrimary
      : kind === 'danger'
        ? theme.danger
        : kind === 'tonal'
          ? theme.onPrimaryContainer
          : theme.primary;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      android_ripple={{ color: theme.border }}
      style={[
        styles.button,
        { backgroundColor: background },
        props.disabled && styles.disabled,
        props.style,
      ]}
    >
      {props.icon && <Icon name={props.icon} size={18} color={color} />}
      <Text style={{ color, fontWeight: '600', fontSize: 15 }}>{props.label}</Text>
    </Pressable>
  );
}

export function Heading(props: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={[styles.heading, { color: theme.textMuted }]}>{props.children}</Text>;
}

const styles = StyleSheet.create({
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
  },
  heading: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
});
