const express = require('express');
const router = express.Router();

const gptRouter = require('./v1/gpt.js')
const assistantRouter = require('./v1/assistant')
const adminRouter = require('./v1/admin')

router.use('/api/gpt', gptRouter);
router.use('/api/assistant', assistantRouter);
router.use('/api/admin', adminRouter);

module.exports = router;