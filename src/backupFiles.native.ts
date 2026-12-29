import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import { maxBytes } from './backup';

export async function exportFile(content: string, name: string) {
  if (Platform.OS === 'android') {
    const folder = await Directory.pickDirectoryAsync();
    const output = folder.createFile(name, 'application/octet-stream');
    output.write(content);
    if (await output.text() !== content) throw new Error('Incomplete file');
    return;
  }
  const file = new File(Paths.cache, name);
  file.create();
  try {
    file.write(content);
    await shareAsync(file.uri);
  } finally {
    file.delete();
  }
}

export async function importFile() {
  const result = await getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const file = new File(result.assets[0].uri);
  try {
    if (file.size > maxBytes) throw new Error('Too large');
    return await file.text();
  } finally {
    file.delete();
  }
}
