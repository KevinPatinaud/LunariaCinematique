import { MAX_GIF_BYTES, readGifTiming } from '../shared/gif.js';

function gifSource(data: ArrayBuffer) {
  return { data, timing: readGifTiming(new Uint8Array(data)) };
}

export type GifSource = ReturnType<typeof gifSource>;
const sources = new Map<string, Promise<GifSource>>();

export function openGif(url: string): Promise<GifSource> {
  const cached = sources.get(url);
  if (cached) return cached;
  const pending = (async () => {
    if (typeof ImageDecoder === 'undefined' || !await ImageDecoder.isTypeSupported('image/gif')) {
      throw new Error('La lecture des GIF est indisponible dans cet environnement.');
    }
    const response = await fetch(url);
    if (!response.ok || Number(response.headers.get('Content-Length')) > MAX_GIF_BYTES) {
      throw new Error('Le GIF est inaccessible ou dépasse 40 Mo.');
    }
    const data = await response.arrayBuffer();
    if (data.byteLength > MAX_GIF_BYTES) throw new Error('Le GIF dépasse 40 Mo.');
    return gifSource(data);
  })();
  if (sources.size >= 2) sources.delete(sources.keys().next().value!);
  sources.set(url, pending);
  void pending.catch(() => { if (sources.get(url) === pending) sources.delete(url); });
  return pending;
}

/** This still exists only while composing an explicitly requested JPG export. */
export async function gifPoster(dataUrl: string): Promise<string> {
  const data = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), char => char.charCodeAt(0));
  const timing = readGifTiming(data);
  const decoder = new ImageDecoder({ type: 'image/gif', data });
  try {
    const { image } = await decoder.decode({ frameIndex: 0 });
    try {
      const canvas = document.createElement('canvas');
      canvas.width = timing.width;
      canvas.height = timing.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canevas GIF indisponible.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL();
    } finally { image.close(); }
  } finally { decoder.close(); }
}
