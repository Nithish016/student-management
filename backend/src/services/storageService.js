import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import { ApiError } from '../utils/ApiError.js';
import { validateUploadFile } from '../middleware/uploadMiddleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const sanitizeFileName = (name = 'file') =>
  path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');

export const uploadFileToStorage = async (file, folder = 'edumanage/assignments') => {
  if (!file) return null;

  const check = validateUploadFile(file);
  if (!check.valid) {
    throw new ApiError(400, check.message);
  }

  const safeName = sanitizeFileName(file.originalname);

  if (isCloudinaryConfigured()) {
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'auto',
          public_id: `${Date.now()}-${path.parse(safeName).name}`,
        },
        (err, result) => {
          if (err) reject(new ApiError(502, `Cloudinary upload failed: ${err.message}`));
          else resolve(result);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: uploaded.secure_url,
      fileMetadata: {
        fileName: file.originalname,
        fileSize: file.size || uploaded.bytes || 0,
        mimeType: file.mimetype,
        publicId: uploaded.public_id,
        storageProvider: 'cloudinary',
      },
    };
  }

  // Fallback local disk storage when Cloudinary environment credentials are not configured
  const relativeDir = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
  const uniquePrefix = crypto.randomUUID().slice(0, 8);
  const storedName = `${Date.now()}-${uniquePrefix}-${safeName}`;
  const fullDir = path.join(LOCAL_UPLOAD_ROOT, relativeDir);
  await fs.mkdir(fullDir, { recursive: true });
  const fullPath = path.join(fullDir, storedName);
  await fs.writeFile(fullPath, file.buffer);

  const relativePath = path.posix.join(relativeDir, storedName);

  return {
    url: `/uploads/${relativePath}`,
    fileMetadata: {
      fileName: file.originalname,
      fileSize: file.size || file.buffer?.length || 0,
      mimeType: file.mimetype,
      publicId: relativePath,
      storageProvider: 'local',
    },
  };
};

export const deleteFileFromStorage = async (fileMetadata) => {
  if (!fileMetadata?.publicId) return;

  if (fileMetadata.storageProvider === 'cloudinary' && isCloudinaryConfigured()) {
    try {
      await cloudinary.uploader.destroy(fileMetadata.publicId, { resource_type: 'raw' });
      await cloudinary.uploader.destroy(fileMetadata.publicId, { resource_type: 'image' });
    } catch {
      // ignore cleanup failures
    }
    return;
  }

  if (fileMetadata.storageProvider === 'local') {
    const candidate = path.resolve(LOCAL_UPLOAD_ROOT, fileMetadata.publicId);
    if (candidate.startsWith(LOCAL_UPLOAD_ROOT)) {
      await fs.unlink(candidate).catch(() => {});
    }
  }
};

export const resolveLocalUploadPath = (publicId = '') => {
  const candidate = path.resolve(LOCAL_UPLOAD_ROOT, publicId);
  if (!candidate.startsWith(LOCAL_UPLOAD_ROOT)) return null;
  return candidate;
};
