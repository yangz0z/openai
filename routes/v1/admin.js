const express = require('express');
const router = express.Router();
const ThreadCleanupScheduler = require('../../service/ThreadCleanupScheduler');
const logger = require('../../utils/logger');

const threadCleanupScheduler = new ThreadCleanupScheduler();

/**
 * Thread 정리 작업 수동 실행
 * POST /api/admin/cleanup/threads
 */
router.post('/cleanup/threads', async (req, res) => {
    try {
        logger.info('수동 Thread 정리 시작');
        await threadCleanupScheduler.executeNow();

        res.json({
            success: true,
            message: 'Thread 정리 작업이 완료되었습니다'
        });
    } catch (error) {
        logger.error('Thread 정리 작업 실패', error);
        res.status(500).json({
            success: false,
            message: 'Thread 정리 작업 중 오류가 발생했습니다',
            error: error.message
        });
    }
});

module.exports = router;
