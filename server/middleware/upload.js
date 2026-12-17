import multer from 'multer';

function fileFilter(_req, file, cb) {
  const allowed = file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf';
  if (!allowed) return cb(new Error('INVALID_FILE_TYPE'));
  cb(null, true);
}

// Memory storage: buffers are persisted to MongoDB GridFS by the routes,
// so uploads work on read-only serverless filesystems (Vercel /var/task).
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter,
});
