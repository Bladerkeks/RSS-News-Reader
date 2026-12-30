import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from './Controls';
import { useTheme } from '../theme';

interface Props {
  title: string;
  submitLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  canSubmit?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** Modaler Dialog; die Zurück-Taste schließt ihn. */
export function Dialog(props: Props) {
  const theme = useTheme();
  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={props.onClose}
          accessibilityLabel="Schließen"
        />
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {props.title}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.body}>
            {props.children}
          </ScrollView>
          <View style={styles.actions}>
            <Button label={props.cancelLabel ?? 'Abbrechen'} onPress={props.onClose} />
            <Button
              label={props.busy ? 'Einen Moment …' : (props.submitLabel ?? 'Speichern')}
              kind={props.danger ? 'danger' : 'primary'}
              disabled={props.busy || props.canSubmit === false}
              onPress={props.onSubmit}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 480, maxHeight: '90%', borderRadius: 24, padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '600' },
  body: { flexGrow: 0 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
