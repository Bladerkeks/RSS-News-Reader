import { Component } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** Fängt Fehler beim Zeichnen ab, damit ein einzelner kaputter Wert nicht die App beendet. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.warn('Darstellung fehlgeschlagen', error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.box}>
        <Text style={styles.title}>Da ist etwas schiefgelaufen</Text>
        <Text style={styles.text}>Deine Quellen und die Leseliste sind gespeichert.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ failed: false })}
          style={styles.button}
        >
          <Text style={styles.label}>Neu laden</Text>
        </Pressable>
      </View>
    );
  }
}

// Feste Farben: die Anzeige soll auch dann erscheinen, wenn das Thema selbst der Fehler ist.
const styles = StyleSheet.create({
  box: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: '#ffffff',
  },
  title: { fontSize: 18, fontWeight: '600', color: '#16181d' },
  text: { textAlign: 'center', color: '#5b6270' },
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 24 },
  label: { fontSize: 16, fontWeight: '600', color: '#1b5fd1' },
});
