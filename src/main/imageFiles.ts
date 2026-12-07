import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import type { AssetRef } from "../shared/model.js";

export const IMAGE_LIMIT = 40 * 1024 * 1024;
export const imageHash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

export function startupVariantRef(id: string): AssetRef {
  return `library://studio_generated/startup/startup-${id}-20x9.png`;
}

export function decodeJpgDataUrl(value: unknown): Buffer {
  const prefix = "data:image/jpeg;base64,";
  if (typeof value !== "string" || !value.startsWith(prefix))
    throw Error("Image JPG invalide.");
  const encoded = value.slice(prefix.length);
  if (encoded.length > 20 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    throw Error("Image JPG invalide ou trop volumineuse.");
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9)
    throw Error("Fichier JPG invalide.");
  return bytes;
}

/** Bound the read itself, including files that grow after stat(). */
export async function readImage(file: string): Promise<Buffer> {
  const handle = await fs.open(file, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > IMAGE_LIMIT)
      throw Error("Image invalide ou supérieure à 40 Mo.");
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const read = await handle.read(
        bytes,
        offset,
        bytes.length - offset,
        null,
      );
      if (!read.bytesRead) break;
      offset += read.bytesRead;
    }
    if (offset !== stat.size)
      throw Error("L’image a changé pendant sa lecture. Réessaie.");
    return bytes.subarray(0, offset);
  } finally {
    await handle.close();
  }
}
