import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseImage, type PdfImage } from './pdf-image.js';
import type { Page } from './pdf-kit.js';

/** How visible the product photos are on a printed document: 70%. */
export const PRODUCT_OPACITY = 0.7;

/** The folder of product photos (apps/api/assets/products), the same from src and from the built dist. */
const FOLDER = fileURLToPath(new URL('../../../assets/products/', import.meta.url));
const MAX_PHOTOS = 4;
let cached: PdfImage[] | null = null;

/** The product photos in the assets folder, in file-name order. Read once; none when the folder has none. */
export function loadProductPhotos(folder = FOLDER): PdfImage[] {
  if (folder === FOLDER && cached) return cached;
  const photos: PdfImage[] = [];
  try {
    const names = readdirSync(folder)
      .filter((name) => /\.(png|jpe?g)$/i.test(name))
      .sort();
    for (const name of names) {
      const type = /\.png$/i.test(name) ? 'png' : 'jpeg';
      const bytes = readFileSync(`${folder}${folder.endsWith('/') ? '' : '/'}${name}`);
      const photo = parseImage(`data:image/${type};base64,${bytes.toString('base64')}`);
      if (photo) photos.push(photo);
      if (photos.length === MAX_PHOTOS) break;
    }
  } catch {
    // No folder or an unreadable file: print without product photos.
  }
  if (folder === FOLDER) cached = photos;
  return photos;
}

/**
 * Scatters the product photos across the empty part of the table body, between `top` and `bottom`, staggered so they
 * sit "here and there" and not in a row, at 70% visibility. Nothing is drawn when there is too little room.
 */
export function drawBodyProducts(
  page: Page,
  area: { left: number; right: number; top: number; bottom: number },
  photos: PdfImage[] = loadProductPhotos(),
): void {
  const height = area.top - area.bottom;
  if (height < 56 || photos.length === 0) return;
  const span = area.right - area.left;
  const box = Math.min(96, height - 12);
  const slots = [
    { at: 0.03, lift: 0 },
    { at: 0.36, lift: 0.5 },
    { at: 0.6, lift: 0 },
    { at: 0.76, lift: 0.5 },
  ];
  photos.forEach((photo, index) => {
    const slot = slots[index];
    if (!slot) return;
    const scale = Math.min(box / photo.width, box / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    const x = Math.min(area.left + span * slot.at, area.right - w - 4);
    const y = area.bottom + 6 + (height - 12 - h) * slot.lift;
    page.withOpacity(PRODUCT_OPACITY, () => page.image(photo, x, y, w, h));
  });
}
