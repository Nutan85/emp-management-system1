import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';

const uploadDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const MIME_EXTENSION = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt',
  'text/csv': '.csv',
};

const MEDIA_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.mp4', '.webm', '.mov', '.mp3', '.m4a', '.ogg', '.wav'];
const DOCUMENT_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.csv'];

const extensionFor = (file) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (MIME_EXTENSION[file.mimetype]) return MIME_EXTENSION[file.mimetype];
  if ([...MEDIA_EXTENSIONS, ...DOCUMENT_EXTENSIONS].includes(ext)) return ext;
  return '';
};

const isAllowed = (file) => {
  if (/^(image|video|audio)\//.test(file.mimetype)) return true;
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (DOCUMENT_EXTENSIONS.includes(ext)) return true;
  return Boolean(MIME_EXTENSION[file.mimetype]);
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = extensionFor(file) || '.bin';
    cb(null, `chat-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

export const chatUpload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!isAllowed(file)) return cb(new Error('CHAT_INVALID_FILE_TYPE'));
    cb(null, true);
  },
});
