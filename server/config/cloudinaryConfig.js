const cloudinary = require('cloudinary').v2;
require('dotenv').config();

// Cloudinary instance for ID verification images
const cloudinaryID = cloudinary.config({
  cloud_name: process.env.CLOUDINARY_ID_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_ID_API_KEY,
  api_secret: process.env.CLOUDINARY_ID_API_SECRET,
  secure: true,
});

module.exports = { cloudinary, cloudinaryID };
