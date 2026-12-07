import { join, resolve } from "node:path";

// Inside the container the process runs from /app, so this is /app/uploads
// (the Docker volume). In local dev it is apps/backend/uploads (gitignored).
export const UPLOAD_DIRECTORY = resolve(
  process.env.UPLOAD_DIRECTORY ?? join(process.cwd(), "uploads"),
);
export const AVATAR_DIRECTORY = join(UPLOAD_DIRECTORY, "avatars");

export function isAvatarFilename(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(png|jpg|gif|webp)$/.test(
      value,
    )
  );
}

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_USER = 50;

export const ALLOWED_FILE_TYPES = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_FILE_TYPES;
