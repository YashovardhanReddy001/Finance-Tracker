import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { beginAutoLockSuppression, endAutoLockSuppression } from '../storage/appLock';

export async function exportTextFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<{ ok: boolean; message: string }> {
  try {
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
        return { ok: true, message: `Downloaded ${filename}` };
      }
      return { ok: false, message: 'Browser download is unavailable in this environment.' };
    }

    const file = new File(Paths.cache, filename);
    if (file.exists) {
      file.delete();
    }
    file.create({ intermediates: true, overwrite: true });
    await file.write(content);

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return {
        ok: true,
        message: `Saved ${filename} to app cache (${file.uri}).`,
      };
    }

    beginAutoLockSuppression();
    try {
      await Sharing.shareAsync(file.uri, {
        mimeType,
        dialogTitle: `Export ${filename}`,
        UTI: mimeType === 'text/csv' ? 'public.comma-separated-values-text' : 'public.json',
      });
    } finally {
      endAutoLockSuppression(1500);
    }

    return { ok: true, message: `Exported ${filename}` };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown export error';
    return { ok: false, message: `Failed to export file: ${reason}` };
  }
}

export async function pickTextFile(
  mimeTypes: string[]
): Promise<{ canceled: true } | { canceled: false; name: string; content: string } | { canceled: false; error: string }> {
  beginAutoLockSuppression();
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: mimeTypes,
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { canceled: true };
    }

    const asset = result.assets[0];

    if (Platform.OS === 'web') {
      if (asset.file) {
        const content = await asset.file.text();
        return { canceled: false, name: asset.name, content };
      }
      const response = await fetch(asset.uri);
      const content = await response.text();
      return { canceled: false, name: asset.name, content };
    }

    const file = new File(asset.uri);
    const content = await file.text();
    return { canceled: false, name: asset.name, content };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Could not read selected file';
    return { canceled: false, error: reason };
  } finally {
    endAutoLockSuppression(1500);
  }
}

export async function cleanupExportCache(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const cacheDir = Paths.cache;
    if (!cacheDir.exists) return;
    for (const entry of cacheDir.list()) {
      if (entry instanceof File) {
        const name = entry.name;
        const isExportedCsv =
          name.startsWith('kft-ledger-') && name.endsWith('.csv');
        const isExportedBackup =
          name.startsWith('kft-backup-') && name.endsWith('.json');
        if (isExportedCsv || isExportedBackup) {
          try {
            entry.delete();
          } catch {
            // Best-effort cleanup per file
          }
        }
      }
    }
  } catch {
    // Ignore cache enumeration errors on startup
  }
}

const CUSTOM_AVATAR_PREFIX = 'kft-custom-avatar-';

export async function cleanupCustomAvatars(keepUri?: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const docDir = Paths.document;
    if (!docDir.exists) return;
    for (const entry of docDir.list()) {
      if (
        entry instanceof File &&
        entry.name.startsWith(CUSTOM_AVATAR_PREFIX) &&
        entry.uri !== keepUri
      ) {
        try {
          entry.delete();
        } catch {
          // Best-effort cleanup
        }
      }
    }
  } catch {
    // Ignore document directory enumeration errors
  }
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.readAsDataURL(blob);
  });
}

export async function pickCustomAvatarImage(): Promise<
  { canceled: true } | { canceled: false; uri: string } | { canceled: false; error: string }
> {
  beginAutoLockSuppression();
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { canceled: true };
    }

    const asset = result.assets[0];

    if (Platform.OS === 'web') {
      const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
      if (blob.size > 512 * 1024) {
        return {
          canceled: false,
          error: 'Please choose an image under 512 KB for web storage.',
        };
      }
      const dataUrl = await readBlobAsDataUrl(blob);
      return { canceled: false, uri: dataUrl };
    }

    const rawExt = asset.name.split('.').pop()?.toLowerCase() ?? 'png';
    const safeExt = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'png';
    const srcFile = new File(asset.uri);
    const destFile = new File(
      Paths.document,
      `${CUSTOM_AVATAR_PREFIX}${Date.now()}.${safeExt}`
    );
    await srcFile.copy(destFile);
    await cleanupCustomAvatars(destFile.uri);
    return { canceled: false, uri: destFile.uri };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'Could not load selected image.';
    return { canceled: false, error: reason };
  } finally {
    endAutoLockSuppression(1500);
  }
}
