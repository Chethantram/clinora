const express = require('express');
const router = express.Router();
const {
  registerDoctor,
  loginDoctor,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  getProfile,
  logout,
  updateProfile,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware'); // ← add


// Public routes
router.post('/register',         registerDoctor);
router.post('/login',            loginDoctor);
router.post('/verify-otp',       verifyOtp);
router.post('/resend-otp',       resendOtp);
router.post('/forgot-password',  forgotPassword);
router.post('/reset-password',   resetPassword);


router.get('/me', protect, getProfile);  // ← add
router.put('/me',      protect, updateProfile);  // ← add
router.post('/logout', protect, logout);  // ← add (POST for logout)


module.exports = router;