import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_UPLOAD_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
];

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

export const validateUploadFile = (file) => {
  if (!file) return { valid: true };
  if (!ALLOWED_UPLOAD_MIMES.includes(file.mimetype)) {
    return {
      valid: false,
      message: `Unsupported file type: ${file.mimetype}. Allowed types: PDF, DOC, DOCX, TXT, CSV, ZIP, JPG, PNG, WEBP.`,
    };
  }
  if (typeof file.size === 'number' && file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      message: `File size exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }
  return { valid: true };
};

const fileFilter = (_req, file, cb) => {
  if (ALLOWED_UPLOAD_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ApiError(
        400,
        `Unsupported file type: ${file.mimetype}. Allowed types: PDF, DOC, DOCX, TXT, CSV, ZIP, JPG, PNG, WEBP.`
      ),
      false
    );
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
});
