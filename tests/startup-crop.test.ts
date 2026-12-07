import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createStartupCrop } from '../src/main/startupCrop.js';
import { fitStartupCrop, startupCropFits, startupCropLayout, type StartupCropRequest } from '../src/shared/startupCrop.js';

test('startup crop keeps integer 20:9 frames within the source at any supported angle', () => {
  const source = { width: 1774, height: 887 };
  const initial = startupCropLayout(source, { turns: 0, straighten: 0 });
  assert.deepEqual(fitStartupCrop(initial, initial.maxUnits), { x: 7, y: 48, width: 1760, height: 792 });
  for (const size of [source, { width: 921, height: 1601 }, { width: 75, height: 99 }]) {
    for (const turns of [0, 1, 2, 3]) {
      for (const straighten of [-15, -7.4, -0.1, 0, 0.1, 3.2, 15]) {
        const layout = startupCropLayout(size, { turns, straighten });
        for (const units of [1, Math.max(1, layout.maxUnits - 1), layout.maxUnits]) {
          for (const center of [undefined, { x: -45, y: -11 }, { x: 9999, y: 30 }, { x: 400, y: 300 }]) {
            const rect = fitStartupCrop(layout, units, center);
            assert.equal(startupCropFits(layout, rect), true, JSON.stringify({ size, turns, straighten, units, center, rect }));
            assert.equal(rect.width * 9, rect.height * 20);
          }
        }
      }
    }
  }
});

test('startup crop extracts the selected pixels, keeps the source and rejects stale or invalid frames', async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-startup-crop-'));
  const root = await fs.realpath(temporary);
  try {
    const raw = Buffer.alloc(100 * 60 * 3);
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 100; x++) {
        raw.set([x, y, (x + y) % 255], (y * 100 + x) * 3);
      }
    }
    const png = await sharp(raw, { raw: { width: 100, height: 60, channels: 3 } }).png().toBuffer();
    const file = path.join(root, 'art.png');
    await fs.writeFile(file, png);
    const { mtimeMs } = await fs.stat(file);
    const request: StartupCropRequest = {
      ref: 'library://art.png', libraryRoot: root, modified: mtimeMs, source: { width: 100, height: 60 },
      rect: { x: 20, y: 13, width: 60, height: 27 }, turns: 0, straighten: 0,
    };
    const ref = await createStartupCrop(root, request);
    assert.match(ref, /^library:\/\/studio_generated\/startup\/startup-crop-[a-f0-9]+-20x9\.png$/);
    assert.equal(await createStartupCrop(root, request), ref);
    const cropped = await sharp(path.join(root, ref.slice(10))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([cropped.info.width, cropped.info.height], [60, 27]);
    assert.deepEqual(cropped.data, await sharp(png).extract({ left: 20, top: 13, width: 60, height: 27 }).raw().toBuffer());
    assert.deepEqual(await fs.readFile(file), png);
    await assert.rejects(createStartupCrop(root, { ...request, modified: mtimeMs - 1 }), /source a changé/);
    await assert.rejects(createStartupCrop(root, { ...request, rect: { ...request.rect, width: 61 } }), /cadre 20:9/);
    await assert.rejects(createStartupCrop(root, { ...request, ref: 'library://../art.png' }), /réglages/);

    const dated = await sharp(png).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const portrait = path.join(root, 'portrait.jpg');
    await fs.writeFile(portrait, dated);
    const oriented = {
      ...request, ref: 'library://portrait.jpg', modified: (await fs.stat(portrait)).mtimeMs,
      source: { width: 60, height: 100 }, turns: 1, straighten: 8,
    } as const;
    const layout = startupCropLayout(oriented.source, oriented);
    const rect = fitStartupCrop(layout, layout.maxUnits);
    const rotated = await createStartupCrop(root, { ...oriented, rect });
    const decoded = await sharp(path.join(root, rotated.slice(10))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([decoded.info.width, decoded.info.height], [rect.width, rect.height]);
    for (let pixel = 3; pixel < decoded.data.length; pixel += 4) assert.equal(decoded.data[pixel], 255);
    const upright = await sharp(dated).autoOrient().png().toBuffer();
    const transformed = await sharp(upright).rotate(98, { background: '#0000' }).png().toBuffer();
    const expected = await sharp(transformed)
      .extract({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }).ensureAlpha().raw().toBuffer();
    assert.deepEqual(decoded.data, expected);
    assert.deepEqual(await fs.readFile(portrait), dated);
  } finally {
    const tempBase = await fs.realpath(os.tmpdir());
    if (path.dirname(root) === tempBase && path.basename(root).startsWith('lunaria-startup-crop-')) {
      await fs.rm(root, { recursive: true, force: true });
    }
  }
});
