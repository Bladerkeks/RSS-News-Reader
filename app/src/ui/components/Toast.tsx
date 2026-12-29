import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

export interface ToastMessage {
  id: number;
  text: string;
  canUndo: boolean;
}

export function Toast(props: { toast: ToastMessage | null; onUndo: () => void; bottom: number }) {
  const theme = useTheme();
  if (!props.toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.area, { bottom: props.bottom }]}>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: theme.isDark ? theme.surfaceMuted : '#2b2e36' }]}
      >
        <Text style={styles.text}>{props.toast.text}</Text>
        {props.toast.canUndo && (
          <Pressable onPress={props.onUndo} accessibilityRole="button" hitSlop={8}>
            <Text style={[styles.undo, { color: theme.isDark ? theme.primary : '#9fc0ff' }]}>
              Rückgängig
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 48,
    maxWidth: 560,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    elevation: 6,
  },
  text: { color: '#fff', fontSize: 14, flexShrink: 1 },
  undo: { fontWeight: '700', fontSize: 14 },
});
