const express = require('express');
const router = express.Router();
const multer = require('multer');
const { protect } = require('../middleware/authMiddleware');
const {
  uploadFile,
  getUploads,
  getSignedUrl,
  deleteUpload,
  extractFromUpload,
  getExtractions,
  generateInsights,
  getInsights,
} = require('../controllers/uploadController');

// Multer — store in memory, max 10MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(protect);

router.post('/:patientId',                          upload.single('file'), uploadFile);
router.get('/:patientId',                           getUploads);
router.get('/:patientId/:uploadId/url',             getSignedUrl);
router.delete('/:patientId/:uploadId',              deleteUpload);
router.post('/:patientId/:uploadId/extract',        extractFromUpload);
router.get('/:patientId/extractions',               getExtractions);
router.post('/:patientId/:extractionId/insights',   generateInsights);
router.get('/:patientId/insights',                  getInsights);

module.exports = router;