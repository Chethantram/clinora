const express = require('express');
const router = express.Router();
const { getAuditLogs, exportAuditCsv } = require('../controllers/auditController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/',       getAuditLogs);
router.get('/export', exportAuditCsv);

module.exports = router;