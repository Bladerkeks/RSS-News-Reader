import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Lässt den Nutzer eine OPML-Datei wählen; null, wenn er abbricht. */
export async function pickOpmlText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/x-opml', 'text/xml', 'application/xml', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? new File(asset.uri).text() : null;
}

/** Schreibt die Datei in den Cache und öffnet das Teilen-Menü von Android. */
export async function shareOpml(xml: string): Promise<void> {
  const file = new File(Paths.cache, 'rss-quellen.opml');
  if (file.exists) file.delete();
  file.create();
  file.write(xml);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/x-opml',
    dialogTitle: 'Quellen exportieren',
  });
}
