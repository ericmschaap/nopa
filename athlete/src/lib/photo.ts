// Shrinking a photo in the browser before upload (#42). Drawing it on a canvas and saving a new
// JPEG keeps only the pixels: location and every other piece of camera data are left behind.
import { fitWithin } from './post';

export async function shrinkPhoto(file: Blob, max = 1280, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('photo_unreadable'))), 'image/jpeg', quality));
}
