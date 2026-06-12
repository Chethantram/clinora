const express = require('express');
const router = express.Router();
const {
  getAppointments,
  getAppointment,
  updateAppointment,
  deleteAppointment,
  resendEmail,
} = require('../controllers/appointmentController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/',                    getAppointments);
router.get('/:id',                 getAppointment);
router.put('/:id',                 updateAppointment);
router.delete('/:id',              deleteAppointment);
router.post('/:id/resend-email',   resendEmail);

module.exports = router;