const express = require('express');
const cors = require('cors');
require('dotenv').config();
const authRoutes = require('./routes/authRoutes.js');
const patientRoutes = require('./routes/patientRoutes.js'); // ← add
const uploadRoutes = require('./routes/uploadRoutes.js');
const dashboardRoutes = require('./routes/dashboardRoutes.js');
const reportRoutes = require('./routes/reportRoutes.js');
const auditRoutes = require('./routes/auditRoutes.js');
const appointmentRoutes = require('./routes/appointmentRoutes.js');
const notificationRoutes = require('./routes/notificationRoutes.js');





const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors(
  {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
  }
));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Basic Health Route
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});


app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes); // ← add
app.use('/api/uploads', uploadRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/notifications', notificationRoutes);





// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
