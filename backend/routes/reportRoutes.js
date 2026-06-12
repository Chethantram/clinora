const express = require('express');
const router = express.Router();
const { getPatientList, getPatientReport } = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/patients',     getPatientList);
router.get('/:patientId',   getPatientReport);

module.exports = router;