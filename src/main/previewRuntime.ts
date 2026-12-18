import { createHash } from 'node:crypto';
import { constants, promises as fs } from 'node:fs';
import path from 'node:path';

const excluded = new Set(['.git', 'tests', 'tools', 'docs', 'build', 'exports', 'work']);
const fileIndex = /^filesystem_cache\d+$/;
const imports = new Set(['imported', 'uid_cache.bin', '.gdignore', 'global_script_class_cache.cfg']);

export function includePreviewFile(relative: string, copyImports: boolean): boolean {
  const [first, second, third] = relative.split(path.sep);
  if (excluded.has(first) || path.basename(relative) === '.lunaria-campaign-publish.lock') return false;
  if (first !== '.godot') return true;
  if (!copyImports) return false;
  // Only the filesystem index is useful here. Do not copy the user's editor settings.
  if (second === 'editor') return !third || fileIndex.test(third);
  return !second || imports.has(second);
}

// Godot records file timestamps with second precision. A media replacement in the
// same second must still be detected even when an existing index was copied.
export async function invalidatePreviewIndex(snapshot: string) {
  const editor = path.join(snapshot, '.godot', 'editor');
  const files = await fs.readdir(editor).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const file of files) if (fileIndex.test(file)) await fs.unlink(path.join(editor, file));
}

// Wait for every in-flight operation before deleting a failed snapshot.
async function inBatches<T>(items: string[], size: number, run: (item: string) => Promise<T>, collect?: (value: T) => void) {
  for (let i = 0; i < items.length; i += size) {
    const results = await Promise.allSettled(items.slice(i, i + size).map(run));
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
      collect?.(result.value);
    }
  }
}

/** Only an in-memory stamp. Never trust a list of files supplied by a previous Studio process. */
export async function inspectPreviewTree(root: string, snapshot = false) {
  const files: string[] = [];
  const directories: string[] = [];
  async function visit(relative: string) {
    const entries = await fs.readdir(path.join(root, relative), { withFileTypes: true });
    for (const entry of entries) {
      const child = path.join(relative, entry.name);
      if (!snapshot && !includePreviewFile(child, true)) continue;
      if (entry.isSymbolicLink()) throw Error('Lien interdit dans la copie temporaire : ' + child);
      if (entry.isDirectory()) {
        directories.push(child);
        await visit(child);
      } else if (entry.isFile()) files.push(child);
      else throw Error('Fichier non régulier dans la copie temporaire : ' + child);
    }
  }
  await visit('');
  const hash = createHash('sha256');
  for (const dir of directories.sort()) hash.update(dir + '/\0');
  await inBatches(files.sort(), 64, async relative => {
    const stat = await fs.lstat(path.join(root, relative), { bigint: true });
    if (!stat.isFile()) throw Error('Fichier de test invalide : ' + relative);
    return [relative, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('\0');
  }, stamp => hash.update(stamp + '\0'));
  return { files, directories, stamp: hash.digest('hex') };
}

export async function copyPreviewRuntime(source: string, snapshot: string) {
  const tree = await inspectPreviewTree(source);
  for (const dir of tree.directories) await fs.mkdir(path.join(snapshot, dir));
  // Independent files, including the Godot imports. No hard links back to the game.
  await inBatches(tree.files, 8, relative =>
    fs.copyFile(path.join(source, relative), path.join(snapshot, relative), constants.COPYFILE_EXCL),
  );
  return tree.stamp;
}
