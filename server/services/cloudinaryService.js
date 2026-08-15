const cloudinary = require('cloudinary').v2;
const { Readable } = require('stream');
require('dotenv').config();

/**
 * Upload a file buffer to a specific Cloudinary environment.
 * @param {Buffer} buffer - File buffer from multer memoryStorage
 * @param {string} folder - Cloudinary folder name (e.g. 'id_uploads')
 * @param {object} credentials - { cloud_name, api_key, api_secret }
 * @returns {Promise<string>} - Secure URL of the uploaded file
 */
async function uploadToCloudinary(buffer, folder, credentials) {
  // Temporarily reconfigure cloudinary with the given credentials
  cloudinary.config({
    cloud_name: credentials.cloud_name,
    api_key: credentials.api_key,
    api_secret: credentials.api_secret,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );

    // Convert buffer to readable stream and pipe into Cloudinary upload stream
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(uploadStream);
  });
}

/**
 * Upload an ID photo (front or back) to the ID-dedicated Cloudinary account.
 * @param {Buffer} buffer
 * @param {string} subfolder - e.g. 'front' or 'back'
 * @returns {Promise<string>}
 */
async function uploadIDImage(buffer, subfolder = 'id_uploads') {
  return uploadToCloudinary(buffer, subfolder, {
    cloud_name: process.env.CLOUDINARY_ID_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_ID_API_KEY,
    api_secret: process.env.CLOUDINARY_ID_API_SECRET,
  });
}

/**
 * Upload a report photo to Cloudinary.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function uploadReportImage(buffer) {
  const credentials = {
    cloud_name: process.env.CLOUDINARY_REPORTS_CLOUD_NAME || process.env.CLOUDINARY_ID_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_REPORTS_API_KEY || process.env.CLOUDINARY_ID_API_KEY,
    api_secret: process.env.CLOUDINARY_REPORTS_API_SECRET || process.env.CLOUDINARY_ID_API_SECRET,
  };
  return uploadToCloudinary(buffer, 'report_uploads', credentials);
}

/**
 * Upload an animal profile photo to the animal profile dedicated Cloudinary account.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function uploadAnimalProfileImage(buffer) {
  const credentials = {
    cloud_name: process.env.CLOUDINARY_ANIMAL_PROFILE_CLOUD_NAME || process.env.CLOUDINARY_ID_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_ANIMAL_PROFILE_API_KEY || process.env.CLOUDINARY_ID_API_KEY,
    api_secret: process.env.CLOUDINARY_ANIMAL_PROFILE_API_SECRET || process.env.CLOUDINARY_ID_API_SECRET,
  };
  return uploadToCloudinary(buffer, 'animal_profiles', credentials);
}

/**
 * Upload a proof of redemption/adoption photo to Cloudinary.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function uploadProofImage(buffer) {
  const credentials = {
    cloud_name: process.env.CLOUDINARY_ANIMAL_PROFILE_CLOUD_NAME || process.env.CLOUDINARY_ID_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_ANIMAL_PROFILE_API_KEY || process.env.CLOUDINARY_ID_API_KEY,
    api_secret: process.env.CLOUDINARY_ANIMAL_PROFILE_API_SECRET || process.env.CLOUDINARY_ID_API_SECRET,
  };
  return uploadToCloudinary(buffer, 'proof_uploads', credentials);
}

/**
 * Upload an event picture to the dedicated Events Cloudinary account.
 * @param {Buffer|string} bufferOrDataUrl
 * @returns {Promise<string>}
 */
async function uploadEventImage(bufferOrDataUrl) {
  const credentials = {
    cloud_name: process.env.CLOUDINARY_EVENTS_CLOUD_NAME || process.env.CLOUDINARY_ID_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_EVENTS_API_KEY || process.env.CLOUDINARY_ID_API_KEY,
    api_secret: process.env.CLOUDINARY_EVENTS_API_SECRET || process.env.CLOUDINARY_ID_API_SECRET,
  };

  let buffer = bufferOrDataUrl;
  if (typeof bufferOrDataUrl === 'string' && bufferOrDataUrl.startsWith('data:')) {
    const match = bufferOrDataUrl.match(/^data:(.+);base64,(.+)$/);
    if (match) {
      buffer = Buffer.from(match[2], 'base64');
    }
  }

  return uploadToCloudinary(buffer, 'events_uploads', credentials);
}

module.exports = { uploadIDImage, uploadReportImage, uploadAnimalProfileImage, uploadProofImage, uploadEventImage };


