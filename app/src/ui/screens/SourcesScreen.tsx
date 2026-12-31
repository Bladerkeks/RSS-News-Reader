import { ScrollView, StyleSheet, Text, View } from 'react-native';
import appConfig from '../../../app.json';
import { averageDuration, isSlow } from '../../domain/fetchStats';
import { BROKEN_AFTER_FAILURES } from '../../feeds/fetcher';
import type { Category, Source, SourceFetchInfo } from '../../domain/types';
import { Button, IconButton } from '../components/Controls';
import { useTheme } from '../theme';

interface Props {
  categories: Category[];
  sources: Source[];
  fetchInfo: Record<string, SourceFetchInfo>;
  missingCount: number;
  onAddCategory: () => void;
  onAddSource: (categoryId: string | null) => void;
  onRename: (category: Category) => void;
  onDeleteCategory: (category: Category) => void;
  onEditSource: (source: Source) => void;
  onToggleMute: (source: Source) => void;
  onToggleCategoryMute: (category: Category) => void;
  onDeleteSource: (source: Source) => void;
  onAddSuggestions: () => void;
  onImport: () => void;
  onExport: () => void;
}

export function SourcesScreen(props: Props) {
  const theme = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        Quellen
      </Text>
      <View style={styles.actions}>
        <Button
          label="Kategorie"
          icon="create-new-folder"
          kind="tonal"
          onPress={props.onAddCategory}
        />
        <Button label="OPML importieren" icon="file-download" onPress={props.onImport} />
        <Button label="OPML exportieren" icon="file-upload" onPress={props.onExport} />
        {props.missingCount > 0 && (
          <Button
            label={`${props.missingCount} Vorschläge ergänzen`}
            icon="playlist-add"
            onPress={props.onAddSuggestions}
          />
        )}
      </View>
      {props.categories.length === 0 && (
        <Text style={{ color: theme.textMuted }}>
          Lege zuerst eine Kategorie an oder importiere eine OPML-Datei.
        </Text>
      )}
      {props.categories.map((category) => {
        const sources = props.sources.filter((source) => source.categoryId === category.id);
        return (
          <View
            key={category.id}
            style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.groupHeader}>
              <Text
                numberOfLines={1}
                style={[
                  styles.groupTitle,
                  { color: category.muted ? theme.textMuted : theme.text },
                ]}
              >
                {category.name}
              </Text>
              <IconButton
                icon={category.muted ? 'volume-off' : 'volume-up'}
                label={`${category.name} ${category.muted ? 'wieder einschalten' : 'stumm schalten'}`}
                onPress={() => props.onToggleCategoryMute(category)}
              />
              <IconButton
                icon="add"
                label={`Quelle zu ${category.name} hinzufügen`}
                onPress={() => props.onAddSource(category.id)}
              />
              <IconButton
                icon="edit"
                label={`${category.name} umbenennen`}
                onPress={() => props.onRename(category)}
              />
              <IconButton
                icon="delete-outline"
                label={`${category.name} löschen`}
                onPress={() => props.onDeleteCategory(category)}
              />
            </View>
            {category.muted && (
              <Text style={{ color: theme.textMuted, fontSize: 12, paddingBottom: 4 }}>
                Stumm: keine Quelle dieser Kategorie wird angezeigt oder abgerufen
              </Text>
            )}
            {sources.length === 0 && (
              <Text style={{ color: theme.textMuted, paddingBottom: 8 }}>Noch keine Quellen</Text>
            )}
            {sources.map((source) => {
              const info = props.fetchInfo[source.id];
              const isBroken = (info?.failures ?? 0) >= BROKEN_AFTER_FAILURES;
              const duration = averageDuration(info);
              const isMuted = source.muted || category.muted;
              const slowColor = !isMuted && isSlow(info) ? theme.warning : null;
              const nameColor = isMuted ? theme.textMuted : (slowColor ?? theme.text);
              return (
                <View key={source.id} style={styles.source}>
                  <View style={styles.sourceText}>
                    <View style={styles.nameRow}>
                      <Text numberOfLines={1} style={[styles.name, { color: nameColor }]}>
                        {source.name}
                      </Text>
                      {duration !== null && (
                        <Text style={{ color: slowColor ?? theme.textMuted, fontSize: 12 }}>
                          ({duration} ms)
                        </Text>
                      )}
                    </View>
                    <Text numberOfLines={1} style={{ color: theme.textMuted, fontSize: 12 }}>
                      {source.url}
                    </Text>
                    {source.muted && (
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        Stumm: wird nicht angezeigt und nicht abgerufen
                      </Text>
                    )}
                    {!isMuted && info && info.failures > 0 && (
                      <Text
                        style={{ color: isBroken ? theme.danger : theme.textMuted, fontSize: 12 }}
                      >
                        {isBroken
                          ? `Liefert keine News: ${info.lastError ?? 'unbekannter Fehler'}`
                          : `Letzter Abruf fehlgeschlagen: ${info.lastError ?? 'unbekannter Fehler'}`}
                      </Text>
                    )}
                  </View>
                  <IconButton
                    icon={isMuted ? 'volume-off' : 'volume-up'}
                    disabled={category.muted}
                    label={`${source.name} ${source.muted ? 'wieder einschalten' : 'stumm schalten'}`}
                    onPress={() => props.onToggleMute(source)}
                  />
                  <IconButton
                    icon="edit"
                    label={`${source.name} bearbeiten`}
                    onPress={() => props.onEditSource(source)}
                  />
                  <IconButton
                    icon="delete-outline"
                    label={`${source.name} löschen`}
                    onPress={() => props.onDeleteSource(source)}
                  />
                </View>
              );
            })}
          </View>
        );
      })}
      <Text style={[styles.version, { color: theme.textMuted }]}>
        Version {appConfig.expo.version}
      </Text>
    </ScrollView>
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  group: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingBottom: 4,
  },
  groupHeader: { flexDirection: 'row', alignItems: 'center' },
  groupTitle: { flex: 1, fontSize: 17, fontWeight: '600' },
  source: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  sourceText: { flex: 1, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  name: { flexShrink: 1, fontSize: 16 },
  version: { fontSize: 12, textAlign: 'center' },
});
