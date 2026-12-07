import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { WorkoutExport } from './workout-export';

export async function saveWorkoutExport({ filename, text }: WorkoutExport) {
  if (!await Sharing.isAvailableAsync()) throw new Error('Sharing unavailable.');
  const folder = new Directory(Paths.cache, `reppd-export-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  folder.create();
  try {
    const file = new File(folder, filename);
    file.create();
    file.write(text);
    await Sharing.shareAsync(file.uri, { UTI: 'public.plain-text', mimeType: 'text/plain' });
  } finally {
    // The share sheet owns the exported copy. Do not retain it in the app.
    try { folder.delete(); } catch { /* The OS can reclaim this cache. */ }
  }
}
