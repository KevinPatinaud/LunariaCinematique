import { spawn, type ChildProcess } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const STAGE_DIR_PATTERN = /^game-[0-9a-f]{32}$/;

/** Terminate a spawned process and its descendants (notably PowerShell -> Godot -> Gradle on Windows). */
export async function terminateProcessTree(child: ChildProcess): Promise<void> {
  const pid = child.pid;
  if (process.platform === 'win32' && typeof pid === 'number' && Number.isInteger(pid) && pid > 0) {
    const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
    const taskkill = path.join(systemRoot, 'System32', 'taskkill.exe');
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        resolve();
      };
      const guard = setTimeout(finish, 10_000);
      try {
        const killer = spawn(taskkill, ['/PID', String(pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        });
        killer.once('error', finish);
        killer.once('close', finish);
      } catch {
        finish();
      }
    });
  }
  try {
    child.kill();
  } catch {
    // Process may already have exited.
  }
}

/** Remove an aborted build's disposable staging directory strictly inside <workDir>/staging/game-<32hex>. */
export async function cleanupBuildStagingDir(
  workDir: string,
  candidate: string | undefined,
): Promise<void> {
  if (!candidate || !path.isAbsolute(candidate)) return;
  const expectedRoot = path.resolve(workDir, 'staging');
  const target = path.resolve(candidate);
  const parent = path.dirname(target);
  const sameParent =
    process.platform === 'win32'
      ? parent.toLowerCase() === expectedRoot.toLowerCase()
      : parent === expectedRoot;
  if (!sameParent || !STAGE_DIR_PATTERN.test(path.basename(target))) return;
  const stat = await fs.lstat(target).catch(() => null);
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) return;
  await fs.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }).catch(() => undefined);
}
