"use client";

import { beginBusinessPhotoUpload, finishBusinessPhotoUpload } from "@/app/actions/business";
import type { ActionResponse } from "@/app/actions/booking";
import { PHOTO_STAGING_BUCKET, type PhotoKind } from "./business-photo";
import { createSupabaseBrowserClient } from "./supabase/browser";

const uploadIds = new WeakMap<File, Map<string, string>>();

export async function uploadBusinessPhoto(businessId: string, file: File, kind: PhotoKind = "cover"): Promise<ActionResponse> {
  const client = createSupabaseBrowserClient();
  if (!client) return { ok: false, error: "Penyimpanan foto belum tersedia." };

  const key = `${businessId}/${kind}`;
  const fileUploads = uploadIds.get(file) ?? new Map<string, string>();
  const uploadId = fileUploads.get(key) ?? crypto.randomUUID();
  fileUploads.set(key, uploadId);
  uploadIds.set(file, fileUploads);

  const input = { businessId, uploadId, kind, contentType: file.type, size: file.size };
  try {
    const upload = await beginBusinessPhotoUpload(input);
    if (!upload.ok) return upload;
    if (upload.token) {
      const { error } = await client.storage.from(PHOTO_STAGING_BUCKET)
        .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
      if (error) return { ok: false, error: "Foto gagal diunggah. Coba lagi." };
    }
    const result = await finishBusinessPhotoUpload(input);
    if (result.ok) fileUploads.delete(key);
    return result;
  } catch {
    return { ok: false, error: "Foto gagal disimpan. Coba lagi." };
  }
}
