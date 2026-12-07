/** Remove Electron's IPC transport prefix so native errors stay readable in the Studio UI. */
export function cleanIpcErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const stripped = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, "")
    .replace(/^Error:\s*/, "")
    .trim();
  return stripped || raw;
}
