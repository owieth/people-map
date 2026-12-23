import type { Crop } from './crop';

const PHOTO_SIZE = 512;

/**
 * Draws the crop into a new JPEG. Only pixels get there, so the place, time and
 * camera in the original are gone.
 */
export async function makePhoto(
  image: HTMLImageElement,
  { x, y, size }: Crop
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(
    1,
    Math.min(PHOTO_SIZE, Math.round(size))
  );
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The browser has no canvas to draw on.');
  // JPEG has no transparency and would make it black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, size, size, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob =>
        blob ? resolve(blob) : reject(new Error('The photo was not encoded.')),
      'image/jpeg',
      0.9
    );
  });
}
