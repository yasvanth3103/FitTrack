import { supabasePublishableKey, supabaseUrl } from "../supabase";
import type { ProgressPhoto } from "../types";
import { toNullableNumber } from "../utils/format";
import { validatePhotoFile } from "../utils/validation";
import { db, ServiceError, unwrap } from "./client";

export const PHOTO_BUCKET = "fittrack-progress";
const SIGNED_URL_SECONDS = 60 * 60;

function toPhoto(r: Record<string, unknown>): ProgressPhoto {
  return {
    id: String(r.id), taken_on: String(r.taken_on), storage_path: String(r.storage_path),
    caption: (r.caption as string | null) ?? null, content_type: (r.content_type as string | null) ?? null,
    size_bytes: toNullableNumber(r.size_bytes), created_at: String(r.created_at ?? ""),
  };
}

export async function listPhotos(): Promise<ProgressPhoto[]> {
  const rows = unwrap(await db().from("progress_photos").select("*").order("taken_on", { ascending: false }).order("created_at", { ascending: false }).limit(1000));
  return (rows ?? []).map(toPhoto);
}

/** Short-lived signed URLs for private images, keyed by storage path. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await db().storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (error) throw new ServiceError(error.message);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.signedUrl && item.path) out[item.path] = item.signedUrl;
  return out;
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Upload to {userId}/{uuid}.{ext} in the private bucket with progress reporting,
 * then record metadata. If the metadata insert fails the uploaded file is removed.
 * supabase-js does not expose upload progress, so the Storage REST endpoint is
 * called with XMLHttpRequest using the signed-in user's access token.
 */
export async function uploadPhoto(
  userId: string,
  file: File,
  meta: { taken_on: string; caption: string | null },
  onProgress: (pct: number) => void,
): Promise<ProgressPhoto> {
  const problem = validatePhotoFile(file);
  if (problem) throw new ServiceError(problem);

  const client = db();
  const { data: sessionData } = await client.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new ServiceError("Your session has expired. Please sign in again.");

  const path = `${userId}/${crypto.randomUUID()}.${EXT[file.type]}`;
  const url = `${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", supabasePublishableKey);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "3600");
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(100); resolve(); return; }
      let msg = `Upload failed (${xhr.status}).`;
      try { const body = JSON.parse(xhr.responseText) as { message?: string; error?: string }; msg = body.message || body.error || msg; } catch { /* keep default */ }
      reject(new ServiceError(msg));
    };
    xhr.onerror = () => reject(new ServiceError("Network error while uploading. Check your connection and try again."));
    xhr.send(file);
  });

  const res = await client.from("progress_photos")
    .insert({ storage_path: path, taken_on: meta.taken_on, caption: meta.caption, content_type: file.type, size_bytes: file.size })
    .select().single();
  if (res.error) {
    await client.storage.from(PHOTO_BUCKET).remove([path]); // don't leave an orphaned file
    unwrap(res);
  }
  return toPhoto(res.data as Record<string, unknown>);
}

/**
 * Delete the stored file first, then the metadata row. Removing an already
 * missing file succeeds, so a retry after a partial failure is safe.
 */
export async function deletePhoto(photo: ProgressPhoto): Promise<void> {
  const client = db();
  const { error } = await client.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
  if (error) throw new ServiceError(error.message);
  unwrap(await client.from("progress_photos").delete().eq("id", photo.id));
}

export async function updatePhoto(id: string, meta: { taken_on: string; caption: string | null }): Promise<void> {
  unwrap(await db().from("progress_photos").update(meta).eq("id", id));
}
