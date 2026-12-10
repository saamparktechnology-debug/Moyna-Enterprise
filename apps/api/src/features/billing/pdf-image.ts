import { deflateSync, inflateSync } from 'node:zlib';

/** A picture ready to go into a PDF: a JPEG passed through as it is, or raw pixels compressed with Flate. */
export interface PdfImage {
  width: number;
  height: number;
  /** `DeviceRGB` or `DeviceGray`. */
  colourSpace: 'DeviceRGB' | 'DeviceGray';
  filter: 'DCTDecode' | 'FlateDecode';
  data: Buffer;
  /** Compressed 8-bit transparency, for a PNG that has it. */
  alpha?: Buffer;
}

const MAX_BYTES = 2_000_000;
const MAX_SIDE = 320;
const cache = new Map<string, PdfImage | null>();

/** Reads a PNG or JPEG data URL. Returns null for anything else, so a bad logo never stops a document being made. */
export function parseImage(dataUrl: string | null | undefined): PdfImage | null {
  if (!dataUrl) return null;
  if (cache.has(dataUrl)) return cache.get(dataUrl) ?? null;
  let image: PdfImage | null = null;
  try {
    const match = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (match && dataUrl.length <= MAX_BYTES * 1.4) {
      const bytes = Buffer.from(match[2] ?? '', 'base64');
      image = match[1]?.toLowerCase() === 'png' ? fromPng(bytes) : fromJpeg(bytes);
    }
  } catch {
    image = null;
  }
  if (cache.size >= 8) cache.delete(cache.keys().next().value as string);
  cache.set(dataUrl, image);
  return image;
}

function fromJpeg(bytes: Buffer): PdfImage | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = bytes[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const length = bytes.readUInt16BE(at + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      const height = bytes.readUInt16BE(at + 5);
      const width = bytes.readUInt16BE(at + 7);
      const parts = bytes[at + 9] ?? 0;
      if (parts !== 1 && parts !== 3) return null;
      return {
        width,
        height,
        colourSpace: parts === 1 ? 'DeviceGray' : 'DeviceRGB',
        filter: 'DCTDecode',
        data: bytes,
      };
    }
    at += 2 + length;
  }
  return null;
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function fromPng(bytes: Buffer): PdfImage | null {
  if (bytes.subarray(1, 4).toString('latin1') !== 'PNG') return null;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let interlace = 0;
  let palette: Buffer = Buffer.alloc(0);
  let transparency: Buffer = Buffer.alloc(0);
  const parts: Buffer[] = [];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const name = bytes.subarray(at + 4, at + 8).toString('latin1');
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (name === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      depth = body[8] ?? 0;
      type = body[9] ?? 0;
      interlace = body[12] ?? 0;
    } else if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') transparency = body;
    else if (name === 'IDAT') parts.push(body);
    else if (name === 'IEND') break;
    at += 12 + length;
  }
  const channels = CHANNELS[type];
  if (!channels || depth !== 8 || interlace !== 0 || width < 1 || height < 1) return null;
  if (width * height > 16_000_000) return null;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(parts));
  if (raw.length < (stride + 1) * height) return null;

  // Undo the PNG line filters.
  const pixels = Buffer.alloc(stride * height);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)] ?? 0;
    const source = row * (stride + 1) + 1;
    const out = row * stride;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? (pixels[out + i - channels] ?? 0) : 0;
      const up = row > 0 ? (pixels[out - stride + i] ?? 0) : 0;
      const upLeft = row > 0 && i >= channels ? (pixels[out - stride + i - channels] ?? 0) : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        add = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      pixels[out + i] = ((raw[source + i] ?? 0) + add) & 0xff;
    }
  }

  // Shrink a big picture by averaging blocks, so a logo never bloats every document.
  const factor = Math.max(1, Math.ceil(Math.max(width, height) / MAX_SIDE));
  const outW = Math.max(1, Math.floor(width / factor));
  const outH = Math.max(1, Math.floor(height / factor));
  const colour = Buffer.alloc(outW * outH * 3);
  const alpha = Buffer.alloc(outW * outH);
  let hasAlpha = false;
  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      for (let dy = 0; dy < factor; dy += 1) {
        for (let dx = 0; dx < factor; dx += 1) {
          const p = ((y * factor + dy) * width + (x * factor + dx)) * channels;
          const v0 = pixels[p] ?? 0;
          let pr = v0;
          let pg = v0;
          let pb = v0;
          let pa = 255;
          if (type === 2 || type === 6) {
            pg = pixels[p + 1] ?? 0;
            pb = pixels[p + 2] ?? 0;
            if (type === 6) pa = pixels[p + 3] ?? 255;
          } else if (type === 3) {
            pr = palette[v0 * 3] ?? 0;
            pg = palette[v0 * 3 + 1] ?? 0;
            pb = palette[v0 * 3 + 2] ?? 0;
            pa = transparency[v0] ?? 255;
          } else if (type === 4) pa = pixels[p + 1] ?? 255;
          // Weigh colour by opacity so a transparent edge does not bleed black into the logo.
          r += pr * pa;
          g += pg * pa;
          b += pb * pa;
          a += pa;
          count += 1;
        }
      }
      const o = y * outW + x;
      alpha[o] = Math.round(a / count);
      if (alpha[o] !== 255) hasAlpha = true;
      const weight = a || 1;
      colour[o * 3] = Math.round(r / weight);
      colour[o * 3 + 1] = Math.round(g / weight);
      colour[o * 3 + 2] = Math.round(b / weight);
    }
  }
  return {
    width: outW,
    height: outH,
    colourSpace: 'DeviceRGB',
    filter: 'FlateDecode',
    data: deflateSync(colour),
    ...(hasAlpha ? { alpha: deflateSync(alpha) } : {}),
  };
}
