import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { DocSlotKey, UploadedDoc } from '../types/referto';

const MAX_UPLOAD_BYTES = 950_000; // Sinfonia4You max is 1 MB

async function compressImageUnderLimit(uri: string): Promise<{
  uri: string;
  sizeBytes: number;
  base64: string;
}> {
  // Start at 2000px for crisp Vision AI reading, stepping down if > 950 KB
  let width = 2000;
  let compress = 0.85;

  for (let attempt = 0; attempt < 5; attempt++) {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width } }],
      {
        compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    const base64 = result.base64 ?? '';
    const estimatedBytes = Math.floor((base64.length * 3) / 4);
    if (estimatedBytes <= MAX_UPLOAD_BYTES || attempt === 4) {
      return {
        uri: result.uri,
        sizeBytes: estimatedBytes,
        base64,
      };
    }

    width = Math.max(1100, Math.round(width * 0.8));
    compress = Math.max(0.45, compress - 0.12);
  }

  throw new Error('Impossibile comprimere la foto sotto 1 MB.');
}

function buildFilename(slot: DocSlotKey, ext: 'jpg' | 'pdf'): string {
  switch (slot) {
    case 'mod2':
      return `mod2.${ext}`;
    case 'distintaCasa':
      return `distinta_casa.${ext}`;
    case 'distintaFuori':
      return `distinta_fuori.${ext}`;
    case 'taccuino':
      return `taccuino.${ext}`;
  }
}

export async function pickFromCamera(
  slot: DocSlotKey,
  label: string
): Promise<UploadedDoc | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Permesso fotocamera negato. Abilitalo dalle Impostazioni iOS.');
  }

  const res = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.92,
    allowsEditing: false,
  });

  if (res.canceled || !res.assets?.length) return null;

  const compressed = await compressImageUnderLimit(res.assets[0].uri);
  return {
    slot,
    label,
    uri: compressed.uri,
    name: buildFilename(slot, 'jpg'),
    mimeType: 'image/jpeg',
    sizeBytes: compressed.sizeBytes,
    base64: compressed.base64,
  };
}

export async function pickFromGallery(
  slot: DocSlotKey,
  label: string
): Promise<UploadedDoc | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Permesso Galleria negato. Abilitalo dalle Impostazioni iOS.');
  }

  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.92,
    allowsEditing: false,
  });

  if (res.canceled || !res.assets?.length) return null;

  const compressed = await compressImageUnderLimit(res.assets[0].uri);
  return {
    slot,
    label,
    uri: compressed.uri,
    name: buildFilename(slot, 'jpg'),
    mimeType: 'image/jpeg',
    sizeBytes: compressed.sizeBytes,
    base64: compressed.base64,
  };
}

export async function pickPdfDocument(
  slot: DocSlotKey,
  label: string
): Promise<UploadedDoc | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (res.canceled || !res.assets?.length) return null;

  const asset = res.assets[0];
  const mime = (asset.mimeType ?? '').toLowerCase();

  if (mime.startsWith('image/')) {
    const compressed = await compressImageUnderLimit(asset.uri);
    return {
      slot,
      label,
      uri: compressed.uri,
      name: buildFilename(slot, 'jpg'),
      mimeType: 'image/jpeg',
      sizeBytes: compressed.sizeBytes,
      base64: compressed.base64,
    };
  }

  const base64 = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const sizeBytes = asset.size ?? Math.floor((base64.length * 3) / 4);

  if (sizeBytes > 1_048_576 && slot !== 'taccuino') {
    throw new Error(
      `Il PDF "${asset.name}" pesa ${(sizeBytes / 1_048_576).toFixed(2)} MB (Sinfonia4You accetta max 1 MB). Fai una foto o comprimi il PDF.`
    );
  }

  return {
    slot,
    label,
    uri: asset.uri,
    name: buildFilename(slot, 'pdf'),
    mimeType: 'application/pdf',
    sizeBytes,
    base64,
  };
}
