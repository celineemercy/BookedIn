export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_STAGING_BUCKET = "business-image-uploads";
export const PHOTO_PUBLIC_BUCKET = "business-images";
export const BUSINESS_PHOTO_PATH = "/api/business-photos/";

export function isManagedBusinessPhoto(url: string) {
  return url.startsWith(BUSINESS_PHOTO_PATH);
}

export const photoExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type PhotoType = keyof typeof photoExtensions;
export type PhotoKind = "cover" | "gallery";

export function isBusinessPhoto(size: number, type: string): type is PhotoType {
  return Number.isInteger(size) && size > 0 && size <= PHOTO_MAX_BYTES && Object.hasOwn(photoExtensions, type);
}

export async function hasPhotoSignature(file: Blob, type: PhotoType) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (type === "image/jpeg") return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  if (type === "image/png") {
    return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
  }
  return [82, 73, 70, 70].every((byte, index) => header[index] === byte)
    && [87, 69, 66, 80].every((byte, index) => header[index + 8] === byte);
}
