import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { decodeBody } from '../feeds/charset';
import { OpmlError } from '../feeds/opml';

/** Auch tausend Quellen sind weit kleiner; alles darüber ist die falsche Datei. */
const MAX_OPML_BYTES = 2_000_000;

/** Lässt den Nutzer eine OPML-Datei wählen; null, wenn er abbricht. */
export async function pickOpmlText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/x-opml', 'text/xml', 'application/xml', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  if (file.size > MAX_OPML_BYTES) throw new OpmlError('Die Datei ist zu groß für eine OPML-Datei');
  // Ältere Reader exportieren in Latin-1; der Zeichensatz steht dann im XML-Kopf.
  return decodeBody(await file.bytes(), null);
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
