const express = require('express');
const router = express.Router();
const {
  getDashboard,
  getAppointments,
  createAppointment,
  updateAppointment,
  deleteAppointment,
} = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/',                    getDashboard);
router.get('/appointments',        getAppointments);
router.post('/appointments',       createAppointment);
router.put('/appointments/:id',    updateAppointment);
router.delete('/appointments/:id', deleteAppointment);

module.exports = router;