const express = require('express');
const router = express.Router();
const {
  getPatients,
  getPatient,
  addPatient,
  updatePatient,
  deletePatient,
} = require('../controllers/patientController');
const { protect } = require('../middleware/authMiddleware');

// All patient routes are protected
router.use(protect);

router.get('/',     getPatients);
router.get('/:id',  getPatient);
router.post('/',    addPatient);
router.put('/:id',  updatePatient);
router.delete('/:id', deletePatient);

module.exports = router;