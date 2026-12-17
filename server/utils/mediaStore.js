import mongoose from 'mongoose';
import { GridFSBucket, ObjectId } from 'mongodb';

const BUCKET_NAME = 'media';

function bucket() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database is not connected');
  return new GridFSBucket(db, { bucketName: BUCKET_NAME });
}

// Persist an uploaded file (multer memory storage buffer) into GridFS.
// Returns the media id used in /api/media/:id URLs.
export async function saveUpload(file, ownerId = null) {
  if (!file?.buffer?.length) throw new Error('Empty upload');
  const id = new ObjectId();
  const originalName = String(file.originalname || 'file').slice(0, 200);
  await new Promise((resolve, reject) => {
    const stream = bucket().openUploadStreamWithId(id, originalName, {
      metadata: {
        contentType: file.mimetype || 'application/octet-stream',
        originalName,
        ownerId: ownerId ? String(ownerId) : '',
      },
    });
    stream.on('finish', resolve);
    stream.on('error', reject);
    stream.end(file.buffer);
  });
  return String(id);
}

export async function getMedia(id) {
  if (!ObjectId.isValid(String(id))) return null;
  const oid = new ObjectId(String(id));
  const filesCollection = mongoose.connection.db.collection(`${BUCKET_NAME}.files`);
  const doc = await filesCollection.findOne({ _id: oid });
  if (!doc) return null;
  return {
    stream: bucket().openDownloadStream(oid),
    contentType: doc.metadata?.contentType || 'application/octet-stream',
    originalName: doc.metadata?.originalName || doc.filename || 'file',
    size: doc.length || 0,
  };
}

export async function deleteMedia(id) {
  if (!ObjectId.isValid(String(id))) return;
  await bucket()
    .delete(new ObjectId(String(id)))
    .catch(() => {});
}
