import Constants from 'expo-constants';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_THRESHOLD, learningProgress } from '../../domain/preferences';
import { MAX_AGE_CHOICES } from '../../domain/types';
import type { BackgroundRefresh, Notice, Settings } from '../../domain/types';
import type { AppState } from '../../state/appState';
import { Button, Chip, Heading } from '../components/Controls';
import { useTheme } from '../theme';

const MODES: [BackgroundRefresh, string][] = [
  ['wifi', 'Nur im WLAN'],
  ['any', 'Mit jeder Verbindung'],
  ['off', 'Aus'],
];
const INTERVALS = [1, 2, 4, 8, 12, 24];
const NOTICES: [Notice, string][] = [
  ['broken', 'Quellen ohne News'],
  ['slow', 'Langsame Quellen'],
];

export function SettingsScreen(props: {
  state: AppState;
  onChange: (settings: Partial<Settings>) => void;
  onResetPreferences: () => void;
}) {
  const { state } = props;
  const { settings } = state;
  const theme = useTheme();
  const hidden = settings.hiddenNotices ?? [];
  const progress = learningProgress(state.ratings, DEFAULT_THRESHOLD);
  const missing = Math.max(
    DEFAULT_THRESHOLD.minSwipes - progress.swipes,
    DEFAULT_THRESHOLD.minPerDirection - progress.likes,
    DEFAULT_THRESHOLD.minPerDirection - progress.dislikes,
    0,
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        Einstellungen
      </Text>

      <Section title="Aktualisierung im Hintergrund">
        <Text style={{ color: theme.textMuted }}>
          Beim Öffnen lädt die App immer. Ohne Verbindung passiert nichts.
        </Text>
        <View style={styles.chips}>
          {MODES.map(([mode, label]) => (
            <Chip
              key={mode}
              label={label}
              isActive={settings.backgroundRefresh === mode}
              onPress={() => props.onChange({ backgroundRefresh: mode })}
            />
          ))}
        </View>
        {settings.backgroundRefresh !== 'off' && (
          <>
            <Text style={{ color: theme.textMuted }}>
              Wie oft (frühestens, das System entscheidet mit)
            </Text>
            <View style={styles.chips}>
              {INTERVALS.map((hours) => (
                <Chip
                  key={hours}
                  label={hours === 1 ? 'Stündlich' : `Alle ${hours} Std.`}
                  isActive={settings.intervalHours === hours}
                  onPress={() => props.onChange({ intervalHours: hours })}
                />
              ))}
            </View>
          </>
        )}
      </Section>

      <Section title="Alte News entfernen">
        <Text style={{ color: theme.textMuted }}>
          Ältere News fliegen automatisch raus. Die Leseliste bleibt erhalten.
        </Text>
        <View style={styles.chips}>
          {MAX_AGE_CHOICES.map((days) => (
            <Chip
              key={days}
              label={days === 1 ? 'Nach 1 Tag' : `Nach ${days} Tagen`}
              isActive={settings.maxAgeDays === days}
              onPress={() => props.onChange({ maxAgeDays: days })}
            />
          ))}
        </View>
      </Section>

      <Section title="Hinweise auf der News-Seite">
        <Text style={{ color: theme.textMuted }}>
          Markierte Hinweise werden angezeigt. Antippen blendet sie aus oder wieder ein.
        </Text>
        <View style={styles.chips}>
          {NOTICES.map(([notice, label]) => (
            <Chip
              key={notice}
              label={label}
              isActive={!hidden.includes(notice)}
              onPress={() =>
                props.onChange({
                  hiddenNotices: hidden.includes(notice)
                    ? hidden.filter((entry) => entry !== notice)
                    : [...hidden, notice],
                })
              }
            />
          ))}
        </View>
      </Section>

      <Section title="Lernen">
        <Text style={{ color: theme.text }}>
          {progress.ready
            ? '„Für dich“ ist aktiv und sortiert nach deinem Interesse.'
            : `„Für dich“ startet nach ${DEFAULT_THRESHOLD.minSwipes} Wischgesten, mindestens ${DEFAULT_THRESHOLD.minPerDirection} je Richtung. Noch ${missing}.`}
        </Text>
        <Text style={{ color: theme.textMuted }}>
          {progress.likes} interessant · {progress.dislikes} nicht interessant
        </Text>
        <Button
          label="Präferenzen löschen"
          kind="danger"
          icon="delete-outline"
          onPress={props.onResetPreferences}
          style={styles.start}
        />
      </Section>

      <Section title="Über die App">
        <Text style={{ color: theme.textMuted }}>
          Version {Constants.expoConfig?.version ?? '?'}. Alles bleibt auf deinem Gerät: kein
          Server, kein Login.
        </Text>
      </Section>
    </ScrollView>
  );
}

function Section(props: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Heading>{props.title}</Heading>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 12,
    gap: 12,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    minHeight: 44,
    textAlignVertical: 'center',
    paddingHorizontal: 4,
  },
  section: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  start: { alignSelf: 'flex-start' },
});
