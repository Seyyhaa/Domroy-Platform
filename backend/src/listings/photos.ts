import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ApiError } from "../http/errors.js";

const MAX_BYTES = 2 * 1024 * 1024;
const kinds = [
  {
    mime: "image/jpeg",
    extension: "jpg",
    matches: (b: Buffer) => b.subarray(0, 3).toString("hex") === "ffd8ff",
  },
  {
    mime: "image/png",
    extension: "png",
    matches: (b: Buffer) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
  },
  {
    mime: "image/webp",
    extension: "webp",
    matches: (b: Buffer) =>
      b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  },
];

const bad = (message: string) =>
  new ApiError(400, "invalid", "Some fields need fixing", { photos: message });

/** Listing photos arrive as data URLs and are kept as files. The file's own bytes decide its type. */
export class PhotoStore {
  constructor(private readonly folder: string) {}

  /** `current` holds the photos the listing already has. They may be sent back unchanged. */
  save(photos: string[], current: string[] = []): string[] {
    const files = photos.map((photo) => {
      if (current.includes(photo)) return { url: photo };
      const [, mime, data] = photo.match(/^data:([a-z/]+);base64,([A-Za-z0-9+/=]+)$/) ?? [];
      const kind = kinds.find((k) => k.mime === mime);
      if (!kind || !data) throw bad("Photos must be JPG, PNG or WebP images");
      const bytes = Buffer.from(data, "base64");
      if (bytes.length > MAX_BYTES) throw bad("Each photo must be 2 MB or smaller");
      if (!kind.matches(bytes)) throw bad("One of the photos isn't a real image");
      return { url: `/uploads/${randomUUID()}.${kind.extension}`, bytes };
    });
    mkdirSync(this.folder, { recursive: true });
    for (const { url, bytes } of files) if (bytes) writeFileSync(this.path(url), bytes);
    return files.map((file) => file.url);
  }

  remove(urls: string[]): void {
    for (const url of urls)
      if (url.startsWith("/uploads/")) rmSync(this.path(url), { force: true });
  }

  private path(url: string): string {
    return join(this.folder, basename(url));
  }
}
