const FlowApiService = require('./FlowApiService');
const RedisService = require('./RedisService');
const CHATBOT_MESSAGES = require('../dictonary/messages');
const logger = require('../utils/logger');

/**
 * AI 서비스들의 공통 기능을 제공하는 베이스 컨트롤러
 */
class BaseAIController {
    constructor(aiService) {
        this.aiService = aiService;
        this.flowService = new FlowApiService();
        this.redisService = new RedisService();
        // 진행 중인 요청들을 추적하는 맵 (roomSrno별로)
        this.activeRequests = new Map();
    }

    /**
     * 공통 요청 처리 로직
     * @param {Object} req - Express 요청 객체
     * @param {Object} res - Express 응답 객체
     * @param {Function} completionHandler - 각 AI 서비스별 완성 처리 함수
     */
    async handleChat(req, res, completionHandler) {
        try {
            const requestData = req.body;
            const chatbotId = requestData.chatbotId;
            const roomSrno = requestData.roomSrno;

            logger.debug(`${chatbotId} 요청 수신`, { requestData });
            // Stop 메시지 처리
            if (requestData.messageCode === 'STOP') {
                if (!this.activeRequests.has(roomSrno)) {
                  logger.debug('진행중인 요청이 없습니다.');
                  return;
                }
                const activeRequest = this.activeRequests.get(roomSrno);
                activeRequest.abortController.abort();
                this.activeRequests.delete(roomSrno);
                logger.info(`요청 중단됨 - roomSrno: ${roomSrno}`);
            }
            // 새로운 요청을 위한 AbortController 생성
            const abortController = new AbortController();
            const requestInfo = {
                abortController,
                timestamp: Date.now(),
                requestData
            };
            this.activeRequests.set(roomSrno, requestInfo);
            let sendMessage = requestData.messageCode === 'MANUAL' ? CHATBOT_MESSAGES.MANUAL[chatbotId.toUpperCase()]  : CHATBOT_MESSAGES[requestData.messageCode];
            let fileInfo = null; // 파일 정보 저장용
            
            // 일반 채팅
            if (!sendMessage) {
                // 🔒 Rate Limit 체크 (분당 호출 횟수 제한)
                const rateLimitResponse = await this.checkAndHandleRateLimit(roomSrno, requestData, res);
                if (rateLimitResponse) {
                    return rateLimitResponse;
                }

                try {
                    const result = await completionHandler(requestData, abortController.signal);
                    if (abortController.signal.aborted) {
                        return res.status(200).json({ success: true, message: '요청이 중단되었습니다.' });
                    }
                    sendMessage = result.response.getFirstChoiceContent();
                    fileInfo = result.file; // 파일 정보 추출
                } catch (error) {
                    if (error.name === 'AbortError') {
                        return res.status(200).json({ success: true, message: '요청이 중단되었습니다.' });
                    }
                    throw error;
                }
            }

            // 플로우 openGate로 응답값 전송
            await this.flowService.sendToChatbotResponseApi(requestData, sendMessage, fileInfo);

            this.activeRequests.delete(roomSrno);

            return res.status(200).json({ success: true });

        } catch (error) {
            if (req.body.roomSrno) {
                this.activeRequests.delete(req.body.roomSrno);
            }
            if (error.name === 'AbortError') {
                return res.status(200).json({ success: true, message: '요청이 중단되었습니다.' });
            }
            
            logger.error(`채팅 처리 중 오류 발생`, error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '내부 서버 오류가 발생했습니다.'
            });
        }
    }

    /**
     * 특정 룸의 진행 중인 요청을 중단
     * @param {string} roomSrno - 룸 시리얼 번호
     */
    abortActiveRequest(roomSrno) {
        if (this.activeRequests.has(roomSrno)) {
            const activeRequest = this.activeRequests.get(roomSrno);
            activeRequest.abortController.abort();
            this.activeRequests.delete(roomSrno);
            logger.info(`요청 중단됨 - roomSrno: ${roomSrno}`);
            return true;
        }
        return false;
    }

    /**
     * 진행 중인 요청 상태 확인
     * @param {string} roomSrno - 룸 시리얼 번호
     * @returns {boolean} 진행 중인 요청이 있는지 여부
     */
    hasActiveRequest(roomSrno) {
        return this.activeRequests.has(roomSrno);
    }

    /**
     * 공통 유효성 검사
     * @param {Object} requestData - 요청 데이터
     * @param {Array} requiredFields - 필수 필드 목록
     */
    validateRequest(requestData, requiredFields = ['roomSrno']) {
        for (const field of requiredFields) {
            if (!requestData[field]) {
                throw new Error(`${field}는 필수 항목입니다.`);
            }
        }
    }

    /**
     * Rate Limit 체크 및 처리
     * @param {string} roomSrno - 방 번호
     * @param {Object} requestData - 요청 데이터
     * @param {Object} res - Express 응답 객체
     * @returns {Promise<Object|null>} Rate limit 초과 시 응답 객체 반환, 통과 시 null
     */
    async checkAndHandleRateLimit(roomSrno, requestData, res) {
        const rateLimit = await this.redisService.checkRateLimit(roomSrno);

        if (!rateLimit.allowed) {
            const { limit, current, remaining, resetIn } = rateLimit;

            logger.warn(`분당 호출 횟수 제한 초과 - roomSrno: ${roomSrno}`, {current, limit, resetIn});

            // 사용자에게 에러 메시지 전송
            const errorMessage = `죄송합니다. 분당 호출 횟수 제한을 초과했습니다.\n\n` +
                               `제한: ${limit}회/분\n` +
                               `현재: ${current}회\n` +
                               `리셋: ${resetIn}초 후\n\n` +
                               `잠시 후 다시 시도해주세요.`;

            await this.flowService.sendToChatbotResponseApi(requestData, errorMessage, null);

            return res.status(429).json({
                success: false,
                code: 'RATE_LIMIT_EXCEEDED',
                message: '분당 호출 횟수를 초과했습니다.',
                details: { limit, current, remaining, resetIn }
            });
        }

        logger.debug(`Rate limit 체크 통과 - roomSrno: ${roomSrno}`, {
            remaining: rateLimit.remaining,
            limit: rateLimit.limit
        });

        return null;
    }
}

module.exports = BaseAIController; 