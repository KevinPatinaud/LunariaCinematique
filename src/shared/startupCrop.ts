import { exactPanoramaSize, type CoreRect, type ImageSize } from './backgroundCorrection.js';
import type { AssetRef } from './model.js';

export const MAX_CROP_STRAIGHTEN = 15;

export interface StartupCropOrientation {
  turns: number;
  straighten: number;
}

export interface StartupCropRequest extends StartupCropOrientation {
  ref: AssetRef;
  modified: number;
  libraryRoot: string;
  source: ImageSize;
  rect: CoreRect;
}

export function startupCropLayout(source: ImageSize, { turns, straighten }: StartupCropOrientation) {
  const angle = turns * 90 + straighten;
  const radians = angle * Math.PI / 180;
  const cos = Math.round(Math.cos(radians) * 1e12) / 1e12;
  const sin = Math.round(Math.sin(radians) * 1e12) / 1e12;
  const horizontal = Math.abs(cos);
  const vertical = Math.abs(sin);
  const viewport = {
    width: Math.round(source.width * horizontal + source.height * vertical),
    height: Math.round(source.width * vertical + source.height * horizontal),
  };
  // Fractional rotations leave triangular corners outside the source.
  const margin = straighten === 0 ? 0 : 1;
  const maxUnits = straighten === 0 ? exactPanoramaSize(viewport).width / 20
    : Math.max(0, Math.floor(Math.min(
      (source.width - 4 * margin) / (20 * horizontal + 9 * vertical),
      (source.height - 4 * margin) / (20 * vertical + 9 * horizontal),
    )));
  return { source, viewport, angle, cos, sin, margin, maxUnits };
}

type CropLayout = ReturnType<typeof startupCropLayout>;

function cropCenterBounds(layout: CropLayout, width: number, height: number) {
  const c = Math.abs(layout.cos);
  const s = Math.abs(layout.sin);
  return {
    x: (layout.source.width - width * c - height * s) / 2 - layout.margin,
    y: (layout.source.height - width * s - height * c) / 2 - layout.margin,
  };
}

export function startupCropFits(layout: CropLayout, rect: CoreRect) {
  const { x, y, width, height } = rect;
  if (![x, y, width, height].every(Number.isSafeInteger) || width < 20 || height < 9
    || width * 9 !== height * 20 || x < 0 || y < 0
    || x + width > layout.viewport.width || y + height > layout.viewport.height) return false;
  const dx = x + width / 2 - layout.viewport.width / 2;
  const dy = y + height / 2 - layout.viewport.height / 2;
  const bounds = cropCenterBounds(layout, width, height);
  return Math.abs(dx * layout.cos + dy * layout.sin) <= bounds.x + 1e-8
    && Math.abs(-dx * layout.sin + dy * layout.cos) <= bounds.y + 1e-8;
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value));
}

export function fitStartupCrop(layout: CropLayout, units: number, center = {
  x: layout.viewport.width / 2,
  y: layout.viewport.height / 2,
}): CoreRect {
  const count = Math.min(layout.maxUnits, Math.max(1, Math.round(units)));
  const width = count * 20;
  const height = count * 9;
  const requested = { x: Math.round(center.x - width / 2), y: Math.round(center.y - height / 2), width, height };
  if (startupCropFits(layout, requested)) return requested;
  const dx = center.x - layout.viewport.width / 2;
  const dy = center.y - layout.viewport.height / 2;
  const bounds = cropCenterBounds(layout, width, height);
  // Keep enough room for rounding the rotated center back to whole pixels.
  const rounding = layout.margin ? Math.SQRT1_2 : 0;
  const x = clamp(dx * layout.cos + dy * layout.sin, Math.max(0, bounds.x - rounding));
  const y = clamp(-dx * layout.sin + dy * layout.cos, Math.max(0, bounds.y - rounding));
  return {
    x: Math.round((layout.viewport.width - width) / 2 + x * layout.cos - y * layout.sin),
    y: Math.round((layout.viewport.height - height) / 2 + x * layout.sin + y * layout.cos),
    width,
    height,
  };
}
