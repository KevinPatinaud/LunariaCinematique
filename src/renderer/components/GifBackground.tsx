import React, { useEffect, useRef, useState } from 'react';
import { gifFrameAt } from '../../shared/gif.js';
import { openGif, type GifSource } from '../gifMedia.js';

export function useGifBackground(url: string) {
  const [result, setResult] = useState<{ url: string; source?: GifSource; error?: boolean }>();
  useEffect(() => {
    if (!url) return;
    let active = true;
    void openGif(url).then(
      source => { if (active) setResult({ url, source }); },
      () => { if (active) setResult({ url, error: true }); },
    );
    return () => { active = false; };
  }, [url]);
  return result?.url === url ? result : undefined;
}

export function GifBackground({ source, elapsed, x, y, width, height, fit, onError }: {
  source: GifSource; elapsed: number; x: number; y: number; width: number; height: number;
  fit: 'cover' | 'contain'; onError: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const request = useRef<((index: number) => void) | null>(null);
  const index = gifFrameAt(source.timing, elapsed);

  useEffect(() => {
    const surface = canvas.current;
    const painter = surface?.getContext('2d');
    if (!surface || !painter) { onError(); return; }
    const target = surface, context = painter;
    const decoder = new ImageDecoder({ type: 'image/gif', data: source.data });
    let active = true, pending = false, drawn = -1, wanted = 0;
    async function draw() {
      if (!active || pending || drawn === wanted) return;
      pending = true;
      const next = wanted;
      try {
        const { image } = await decoder.decode({ frameIndex: next });
        try {
          if (active) {
            context.clearRect(0, 0, target.width, target.height);
            context.drawImage(image, 0, 0, target.width, target.height);
            drawn = next;
          }
        } finally { image.close(); }
      } catch {
        if (active) { active = false; onError(); }
      } finally {
        pending = false;
        if (active && wanted !== drawn) void draw();
      }
    }
    request.current = frame => { wanted = frame; void draw(); };
    return () => { active = false; request.current = null; decoder.close(); };
  }, [source, onError]);

  useEffect(() => { request.current?.(index); }, [source, index]);
  return <foreignObject x={x} y={y} width={width} height={height} pointerEvents="none">
    <canvas ref={canvas} width={source.timing.width} height={source.timing.height}
      style={{ display: 'block', width: '100%', height: '100%', objectFit: fit }}/>
  </foreignObject>;
}
