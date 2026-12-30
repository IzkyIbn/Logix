import { id, now } from "./http";

export const MAX_PHOTOS_PER_MODEL = 10;

export type SaveSharedPhotoResult = {
  saved: boolean;
  deduplicated: boolean;
  limitReached: boolean;
  photoId: string | null;
  imageKey: string | null;
  isPrimary: boolean;
  photoCount: number;
  maxPhotosPerModel: number;
};

export async function saveSharedModelPhoto(
  db: D1Database,
  options: {
    modelId: string;
    imageKey: string;
    photoHash?: string | null;
    caption?: string | null;
    source: "manual" | "scan" | "correction";
    isPrimary?: boolean;
    uploadToR2?: () => Promise<void>;
  },
): Promise<SaveSharedPhotoResult> {
  const { modelId, imageKey, photoHash = null, caption = null, source, isPrimary = false, uploadToR2 } = options;

  const existingPhotos = await db
    .prepare(
      "SELECT id, image_key, photo_hash, is_primary FROM phone_model_photos WHERE phone_model_id=?1 ORDER BY is_primary DESC, created_at DESC",
    )
    .bind(modelId)
    .all<{ id: string; image_key: string; photo_hash: string | null; is_primary: number }>();

  const rows = existingPhotos.results;
  const duplicate = rows.find(
    (row) => row.image_key === imageKey || (photoHash !== null && row.photo_hash !== null && row.photo_hash === photoHash),
  );
  if (duplicate) {
    return {
      saved: false,
      deduplicated: true,
      limitReached: false,
      photoId: duplicate.id,
      imageKey: duplicate.image_key,
      isPrimary: Boolean(duplicate.is_primary),
      photoCount: rows.length,
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
    };
  }

  if (rows.length >= MAX_PHOTOS_PER_MODEL) {
    return {
      saved: false,
      deduplicated: false,
      limitReached: true,
      photoId: null,
      imageKey: null,
      isPrimary: false,
      photoCount: rows.length,
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
    };
  }

  if (uploadToR2) {
    await uploadToR2();
  }

  const hasPrimary = rows.some((row) => Number(row.is_primary) === 1);
  const makePrimary = isPrimary || !hasPrimary;
  const photoId = id();
  const statements: D1PreparedStatement[] = [];
  if (makePrimary && hasPrimary) {
    statements.push(db.prepare("UPDATE phone_model_photos SET is_primary=0 WHERE phone_model_id=?1").bind(modelId));
  }
  statements.push(
    db
      .prepare(
        "INSERT INTO phone_model_photos (id,phone_model_id,image_key,photo_hash,caption,is_primary,source,width,height,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,NULL,?8)",
      )
      .bind(photoId, modelId, imageKey, photoHash, caption || null, makePrimary ? 1 : 0, source, now()),
  );
  await db.batch(statements);

  return {
    saved: true,
    deduplicated: false,
    limitReached: false,
    photoId,
    imageKey,
    isPrimary: makePrimary,
    photoCount: rows.length + 1,
    maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
  };
}
