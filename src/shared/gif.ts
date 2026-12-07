export interface GifAdaptation {
  id: string;
  status: 'queued' | 'generating' | 'ready' | 'failed';
  message: string;
  candidateUrl?: string;
  width?: number;
  height?: number;
}

export const GIF_PANORAMA_RATIO = 20 / 9;

export function isGifPanorama(width: number, height: number): boolean {
  return Math.abs(width / height / GIF_PANORAMA_RATIO - 1) < .01;
}

export const MAX_GIF_BYTES = 40 * 1024 * 1024;

export interface GifTiming {
  width: number;
  height: number;
  ends: number[];
  repetitions: number;
}

/** Read the GIF block structure. The browser decodes and composites the pixels. */
export function readGifTiming(bytes: Uint8Array): GifTiming {
  let offset = 0;
  const invalid = () => new Error('Invalid GIF data');
  const take = (length: number) => {
    const start = offset;
    offset += length;
    if (offset > bytes.length) throw invalid();
    return bytes.subarray(start, offset);
  };
  const uint16 = (data: Uint8Array, start: number) => data[start] + data[start + 1] * 256;
  const ascii = (data: Uint8Array) => String.fromCharCode(...data);
  const byte = () => take(1)[0];
  const skipColorTable = (flags: number) => {
    if (flags & 0x80) take(3 * (2 << (flags & 7)));
  };
  const skipBlocks = () => {
    for (let length = byte(); length !== 0; length = byte()) take(length);
  };

  const signature = ascii(take(6));
  if (signature !== 'GIF87a' && signature !== 'GIF89a') throw invalid();
  const screen = take(7);
  const width = uint16(screen, 0), height = uint16(screen, 2);
  if (!width || !height || width > 8192 || height > 8192 || width * height > 16_777_216) throw invalid();
  skipColorTable(screen[4]);

  const ends: number[] = [];
  let end = 0, delay = 100, repetitions = 1;
  for (;;) {
    const type = byte();
    if (type === 0x3b && ends.length) return { width, height, ends, repetitions };
    if (type === 0x2c) {
      const image = take(9);
      skipColorTable(image[8]);
      take(1); // LZW minimum code size
      skipBlocks();
      end += delay;
      ends.push(end);
      delay = 100;
      continue;
    }
    if (type !== 0x21) throw invalid();
    const label = byte();
    if (label === 0xf9) {
      if (byte() !== 4) throw invalid();
      const control = take(4);
      const hundredths = uint16(control, 1);
      delay = hundredths < 2 ? 100 : hundredths * 10;
      if (byte() !== 0) throw invalid();
    } else if (label === 0xff) {
      const application = ascii(take(byte()));
      const length = byte();
      if (!length) continue;
      const block = take(length);
      if ((application === 'NETSCAPE2.0' || application === 'ANIMEXTS1.0') && length >= 3 && block[0] === 1) {
        const repeats = uint16(block, 1);
        repetitions = repeats ? repeats + 1 : Infinity;
      }
      skipBlocks();
    } else {
      skipBlocks();
      if (label === 0x01) delay = 100; // Plain text consumes its graphic control block.
    }
  }
}

export function gifFrameAt(timing: GifTiming, elapsed: number): number {
  const end = timing.ends[timing.ends.length - 1];
  const elapsedMs = Math.max(0, elapsed * 1000);
  if (elapsedMs >= end * timing.repetitions) return timing.ends.length - 1;
  const time = elapsedMs % end;
  let left = 0, right = timing.ends.length - 1;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (time < timing.ends[middle]) right = middle;
    else left = middle + 1;
  }
  return left;
}
