const express = require('express');
const GptController = require('../../service/GptController');

const router = express.Router();
const gptController = new GptController();

// GPT 완성 API
router.post('/', (req, res) => gptController.handleCompletion(req, res));

router.post('/test', (req, res) => gptController.test(req, res));

// 세션 관리 API
router.post('/session/clear', (req, res) => gptController.clearSession(req, res));
router.get('/session/:roomSrno', (req, res) => gptController.getSessionStatus(req, res));
router.get('/sessions', (req, res) => gptController.handleAllSessions(req, res));

// 헬스체크
router.get('/health', (req, res) => gptController.healthCheck(req, res));

module.exports = router;