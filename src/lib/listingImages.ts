const UPLOADED_IMAGES_KEY = 'quadmarket_uploaded_images_v1';

export type UploadedImagesMap = Record<string, string[]>;

export function readUploadedImagesMap(): UploadedImagesMap {
  try {
    const raw = localStorage.getItem(UPLOADED_IMAGES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as UploadedImagesMap;
  } catch {
    return {};
  }
}

export function saveListingImages(listingId: string, images: string[]) {
  if (!images.length) return;
  try {
    const current = readUploadedImagesMap();
    current[listingId] = images;
    localStorage.setItem(UPLOADED_IMAGES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors gracefully; in-memory state still works
  }
}

export function removeListingImages(listingId: string) {
  try {
    const current = readUploadedImagesMap();
    if (!(listingId in current)) return;
    delete current[listingId];
    localStorage.setItem(UPLOADED_IMAGES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Compresses an uploaded image file to a crisp, lightweight JPEG data URL
 * so previews render instantaneously and fit comfortably in browser storage.
 */
export function compressImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.fillStyle = '#FCF9F4';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
