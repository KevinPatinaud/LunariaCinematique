import { createHash } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';

interface CacheEntry {
  size: number;
  mtimeMs: number;
  ctimeMs: number;
  sha256: string;
}

const MAX_CACHE_ENTRIES = 5000;
const cache = new Map<string, CacheEntry>();

export function sha256Text(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** Stream-hash a file directly from disk without using the stat cache. */
export async function hashFileFresh(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

/** Hash a file using a bounded (size, mtimeMs, ctimeMs) stat cache to avoid re-reading unchanged media. */
export async function hashFileCached(filePath: string): Promise<{ sha256: string; size: number; mtimeMs: number; ctimeMs: number }> {
  const stat = await fs.stat(filePath);
  const existing = cache.get(filePath);
  if (
    existing &&
    existing.size === stat.size &&
    existing.mtimeMs === stat.mtimeMs &&
    existing.ctimeMs === stat.ctimeMs
  ) {
    return { sha256: existing.sha256, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs };
  }
  const sha256 = await hashFileFresh(filePath);
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(filePath, { size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, sha256 });
  return { sha256, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs };
}

export function invalidateHashCache(filePath?: string): void {
  if (filePath) cache.delete(filePath);
  else cache.clear();
}
