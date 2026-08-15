const express = require('express');
const multer = require('multer');
const { getAnimals, createAnimal, searchResidents, updateAnimalStatus, getMyAnimals } = require('../controllers/profilingController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB Limit
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed.'), false);
    }
    cb(null, true);
  },
});

// GET /api/profiling/my-animals - Get logged-in resident's owned animals
router.get('/my-animals', authMiddleware, getMyAnimals);

// GET /api/profiling/animals - Get all animal profiles
router.get('/animals', getAnimals);

// GET /api/profiling/residents - Autocomplete residents search
router.get('/residents', searchResidents);

// POST /api/profiling/animals - Create animal profile with photo upload
router.post('/animals', authMiddleware, upload.single('photo'), createAnimal);

// PATCH /api/profiling/animals/:id - Update animal status (Caretaker & Admin only, with optional proof image upload)
router.patch('/animals/:id', authMiddleware, upload.single('proof'), updateAnimalStatus);


module.exports = router;