import sharp from 'sharp';
import { isGifPanorama, MAX_GIF_BYTES, readGifTiming } from '../shared/gif.js';

/** Bound the decoded animation, including valid GIFs with many compressed frames. */
const MAX_ANIMATION_PIXELS = 120_000_000;
const CHANNELS = 4;
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

export async function prepareGifPanorama(source: Buffer) {
  const timing = readGifTiming(source);
  if (isGifPanorama(timing.width, timing.height)) throw new Error('Ce GIF est déjà au format 20:9.');
  const scale = Math.max(Math.ceil(timing.width / 20), Math.ceil(timing.height / 9));
  const width = 20 * scale, height = 9 * scale;
  const left = Math.floor((width - timing.width) / 2);
  const top = Math.floor((height - timing.height) / 2);
  const padding = { left, top, right: width - timing.width - left, bottom: height - timing.height - top };
  if (width > 8192 || height > 8192 || width * height > 16_777_216 ||
      width * height * timing.ends.length > MAX_ANIMATION_PIXELS) {
    throw new Error('Ce GIF est trop grand pour l’adaptation. Réduis sa résolution ou sa durée.');
  }
  const canvas = await sharp(source).ensureAlpha().extend({ ...padding, background: transparent }).png().toBuffer();
  return { timing, width, height, left, top, canvas };
}

export async function composeGifPanorama(source: Buffer, generated: Buffer, layout: Awaited<ReturnType<typeof prepareGifPanorama>>, signal: AbortSignal) {
  const { timing, width, height, left, top } = layout;
  const panorama = sharp(generated, { limitInputPixels: 16_777_216 });
  const image = await panorama.metadata();
  if (!image.width || !image.height || !isGifPanorama(image.width, image.height)) {
    throw new Error('L’image générée doit être au format 20:9. Réessaie l’adaptation.');
  }
  const backdrop = await panorama.resize(width, height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  for (let index = 3; index < backdrop.length; index += CHANNELS) {
    if (backdrop[index] !== 255) throw new Error('L’image générée contient des zones transparentes.');
  }
  const frameCount = timing.ends.length;
  const decoded = await sharp(source, { animated: true, limitInputPixels: MAX_ANIMATION_PIXELS }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const inputLine = timing.width * CHANNELS, outputLine = width * CHANNELS;
  const inputFrame = inputLine * timing.height, outputFrame = outputLine * height;
  if (decoded.info.width !== timing.width || decoded.info.channels !== CHANNELS || decoded.data.length !== inputFrame * frameCount) {
    throw new Error('Le GIF n’a pas pu être décodé intégralement.');
  }
  const frames = Buffer.allocUnsafe(outputFrame * frameCount);
  for (let index = 0; index < frameCount; index++) {
    signal.throwIfAborted();
    backdrop.copy(frames, index * outputFrame);
    for (let row = 0; row < timing.height; row++) {
      const offset = index * inputFrame + row * inputLine;
      const destination = index * outputFrame + (top + row) * outputLine + left * CHANNELS;
      decoded.data.copy(frames, destination, offset, offset + inputLine);
    }
  }
  const delay = timing.ends.map((end, index) => end - (timing.ends[index - 1] ?? 0));
  const result = await sharp(frames, {
    raw: { width, height: height * frameCount, pageHeight: height, channels: CHANNELS },
    limitInputPixels: MAX_ANIMATION_PIXELS,
  }).gif({
    delay,
    loop: timing.repetitions === Infinity ? 0 : timing.repetitions,
    keepDuplicateFrames: true,
    dither: 0,
  }).toBuffer();
  if (result.length > MAX_GIF_BYTES) throw new Error('La proposition adaptée dépasse 40 Mo.');
  const checked = readGifTiming(result);
  if (checked.width !== width || checked.height !== height || checked.repetitions !== timing.repetitions ||
      checked.ends.length !== frameCount || checked.ends.some((end, index) => end !== timing.ends[index])) {
    throw new Error('Le GIF adapté ne conserve pas le minutage ou la boucle du fichier source.');
  }
  return result;
}
