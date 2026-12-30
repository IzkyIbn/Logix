import { base64ToBytes, bytesToBase64, sha256 } from "./crypto";
import { now } from "./http";
import type { Bindings } from "../types";

const CHUNK_BYTES = 512 * 1024;

export async function putPhoto(
  env: Bindings,
  key: string,
  bytes: Uint8Array,
  contentType: string,
  customMetadata?: Record<string, string>,
): Promise<void> {
  if (env.PHOTOS) {
    await env.PHOTOS.put(key, bytes, {
      httpMetadata: { contentType },
      ...(customMetadata ? { customMetadata } : {}),
    });
    return;
  }

  const etag = (await sha256(bytes)).slice(0, 32);
  const timestamp = now();
  const statements: D1PreparedStatement[] = [
    env.DB.prepare("DELETE FROM media_objects WHERE key=?1").bind(key),
    env.DB.prepare(
      "INSERT INTO media_objects (key, content_type, byte_length, etag, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    ).bind(key, contentType, bytes.byteLength, etag, timestamp),
  ];

  let chunkIndex = 0;
  for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_BYTES) {
    const slice = bytes.subarray(offset, Math.min(offset + CHUNK_BYTES, bytes.byteLength));
    statements.push(
      env.DB.prepare("INSERT INTO media_chunks (object_key, chunk_index, data_base64) VALUES (?1, ?2, ?3)").bind(
        key,
        chunkIndex++,
        bytesToBase64(slice),
      ),
    );
  }
  await env.DB.batch(statements);
}

export async function getPhoto(
  env: Bindings,
  key: string,
): Promise<{ body: BodyInit; contentType: string; etag: string } | null> {
  if (env.PHOTOS) {
    const object = await env.PHOTOS.get(key);
    if (object) {
      return {
        body: object.body,
        contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
        etag: object.httpEtag,
      };
    }
  }

  const meta = await env.DB.prepare("SELECT content_type, byte_length, etag FROM media_objects WHERE key=?1")
    .bind(key)
    .first<{ content_type: string; byte_length: number; etag: string }>();
  if (!meta) return null;

  const chunks = await env.DB.prepare(
    "SELECT data_base64 FROM media_chunks WHERE object_key=?1 ORDER BY chunk_index ASC",
  )
    .bind(key)
    .all<{ data_base64: string }>();

  const assembled = new Uint8Array(meta.byte_length);
  let offset = 0;
  for (const chunk of chunks.results) {
    const decoded = base64ToBytes(chunk.data_base64);
    assembled.set(decoded, offset);
    offset += decoded.byteLength;
  }

  return {
    body: assembled,
    contentType: meta.content_type || "application/octet-stream",
    etag: meta.etag,
  };
}

export async function deletePhoto(env: Bindings, key: string): Promise<void> {
  if (env.PHOTOS) {
    try {
      await env.PHOTOS.delete(key);
    } catch {
      // Best-effort R2 cleanup.
    }
  }
  try {
    await env.DB.prepare("DELETE FROM media_objects WHERE key=?1").bind(key).run();
  } catch {
    // Best-effort D1 media cleanup.
  }
}
