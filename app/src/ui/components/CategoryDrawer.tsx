import { useMemo, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AppState } from '../../state/appState';
import { ALL_NEWS, unreadBySource } from '../../state/selectors';
import type { Scope } from '../../state/selectors';
import { useTheme } from '../theme';
import { Button } from './Controls';
import { Icon } from './Icon';
import { useEffect, useRef } from 'react';

export const DRAWER_WIDTH = 320;

interface Props {
  state: AppState;
  scope: Scope;
  isDocked: boolean;
  onSelect: (scope: Scope) => void;
  onAddCategory: () => void;
  onClose: () => void;
}

/** Seitenmenü mit Kategorien zum Ein- und Ausklappen. Docked daneben, sonst als Schublade. */
export function CategoryDrawer(props: Props) {
  const { state, scope, isDocked } = props;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(DRAWER_WIDTH, width * 0.86);
  const slide = useRef(new Animated.Value(-drawerWidth)).current;
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(scope.categoryId ? [scope.categoryId] : []),
  );

  useEffect(() => {
    if (isDocked) return;
    Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [isDocked, slide]);

  const unread = useMemo(
    () => unreadBySource(state),
    [state.articles, state.status, state.readIds],
  );
  const total = [...unread.values()].reduce((sum, count) => sum + count, 0);
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const panel = (
    <View
      style={[
        styles.panel,
        isDocked
          ? {
              width: DRAWER_WIDTH,
              borderRightWidth: StyleSheet.hairlineWidth,
              borderColor: theme.border,
            }
          : { flex: 1, width: drawerWidth, paddingTop: insets.top, paddingBottom: insets.bottom },
        { backgroundColor: theme.surface },
      ]}
    >
      <ScrollView contentContainerStyle={styles.list}>
        <Row
          label="Alle News"
          count={total}
          isSelected={scope.categoryId === null && scope.sourceId === null}
          onPress={() => props.onSelect(ALL_NEWS)}
        />
        {state.categories.map((category) => {
          const sources = state.sources.filter((source) => source.categoryId === category.id);
          const count = sources.reduce((sum, source) => sum + (unread.get(source.id) ?? 0), 0);
          const isOpen = open.has(category.id);
          return (
            <View key={category.id}>
              <Row
                label={category.name}
                count={count}
                isSelected={scope.categoryId === category.id && scope.sourceId === null}
                expanded={sources.length > 0 ? isOpen : undefined}
                onToggle={() => toggle(category.id)}
                onPress={() => props.onSelect({ categoryId: category.id, sourceId: null })}
              />
              {isOpen &&
                sources.map((source) => (
                  <Row
                    key={source.id}
                    label={source.name}
                    count={unread.get(source.id) ?? 0}
                    indent
                    isSelected={scope.sourceId === source.id}
                    onPress={() => props.onSelect({ categoryId: category.id, sourceId: source.id })}
                  />
                ))}
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Kategorie" icon="add" kind="tonal" onPress={props.onAddCategory} />
      </View>
    </View>
  );

  if (isDocked) return panel;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        accessibilityLabel="Menü schließen"
        onPress={props.onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]}
      />
      <Animated.View style={[styles.drawer, { transform: [{ translateX: slide }] }]}>
        {panel}
      </Animated.View>
    </View>
  );
}

function Row(props: {
  label: string;
  count: number;
  isSelected: boolean;
  indent?: boolean;
  expanded?: boolean;
  onPress: () => void;
  onToggle?: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: props.isSelected ? theme.primaryContainer : 'transparent' },
        props.indent && styles.indent,
      ]}
    >
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: props.isSelected }}
        style={styles.rowMain}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.rowLabel,
            { color: props.isSelected ? theme.onPrimaryContainer : theme.text },
            !props.indent && styles.rowStrong,
          ]}
        >
          {props.label}
        </Text>
        {props.count > 0 && (
          <Text
            style={{
              color: props.isSelected ? theme.onPrimaryContainer : theme.textMuted,
              fontSize: 13,
            }}
          >
            {props.count}
          </Text>
        )}
      </Pressable>
      {props.expanded !== undefined && (
        <Pressable
          onPress={props.onToggle}
          accessibilityRole="button"
          accessibilityLabel={`${props.label} ${props.expanded ? 'einklappen' : 'ausklappen'}`}
          accessibilityState={{ expanded: props.expanded }}
          style={styles.chevron}
        >
          <Icon name={props.expanded ? 'expand-less' : 'expand-more'} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, elevation: 16 },
  panel: { flexShrink: 0 },
  list: { paddingVertical: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, minHeight: 48 },
  indent: { marginLeft: 20 },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  rowLabel: { flex: 1, fontSize: 15 },
  rowStrong: { fontWeight: '600' },
  chevron: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  footer: { padding: 12, alignItems: 'flex-start' },
});
