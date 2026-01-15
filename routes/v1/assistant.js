const express = require('express');
const AssistantController = require('../../service/AssistantController');

const router = express.Router();
const assistantController = new AssistantController();

// Tool을 사용하지 않는 기본 Assistant 채팅 API
router.post('/:assistantId', (req, res) => assistantController.handleBasicChat(req, res));

module.exports = router;