const BaseAIController = require('./BaseAIController');
const GptService = require('./GptService');
const logger = require('../utils/logger');

class GptController extends BaseAIController {
    constructor() {
        const gptService = new GptService();
        super(gptService);
    }

    /**
     * GPT 채팅 전송
     * @param req
     * @param res
     * @returns {Promise<*>}
     */
    async handleCompletion(req, res) {
        return super.handleChat(req, res, async (requestData, abortSignal) => {
            this.validateRequest(requestData, ['roomSrno']);

            // const sessionMessages = await this.redisService.getSessionHistory(requestData.roomSrno, this.chatbotId);
            const sessionMessages = []; // iM캐피탈 요청으로 메세지 배열관리 X 단일메세지로 넘기도록 변경
            const result = await this.aiService.createCompletion(requestData, sessionMessages, abortSignal);
            
            // Redis에 메시지 히스토리 저장
            const { userMessage, assistantMessage } = result;
            // await this.redisService.addToAllMessages(userMessage, assistantMessage, requestData.roomSrno, this.chatbotId);
            
            logger.debug(`GPT 완성 처리 완료 - roomSrno: ${requestData.roomSrno}`);
            
            return result;
        });
    }

    /**
     * 세션 초기화
     */
    async clearSession(req, res) {
        try {
            const { roomSrno } = req.body;
            
            this.validateRequest({ roomSrno }, ['roomSrno']);
            
            await this.redisService.clearSessionHistory(roomSrno, this.chatbotId);
            
            logger.info(`세션 초기화 완료 - roomSrno: ${roomSrno}`);
            
            return res.status(200).json({
                success: true,
                message: '세션이 초기화되었습니다.'
            });
        } catch (error) {
            logger.error(`세션 초기화 중 오류 - roomSrno: ${req.body.roomSrno}`, error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '세션 초기화 중 오류가 발생했습니다.'
            });
        }
    }

    /**
     * GPT 테스트 API
     */
    async test(req, res) {
        try {
            const requestData = req.body;
            logger.debug('GPT 테스트 요청 수신', { requestData });
            
            return res.status(200).json({
                success: true,
                message: 'GPT 테스트 성공',
                data: requestData
            });
        } catch (error) {
            logger.error('GPT 테스트 중 오류', error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || 'GPT 테스트 중 오류가 발생했습니다.'
            });
        }
    }

    /**
     * 세션 상태 확인
     */
    async getSessionStatus(req, res) {
        try {
            const { roomSrno } = req.params;
            
            this.validateRequest({ roomSrno }, ['roomSrno']);
            
            const messages = await this.redisService.getSessionHistory(roomSrno, this.chatbotId);
            
            logger.debug(`세션 상태 조회 - roomSrno: ${roomSrno}`, { messageCount: messages.length });
            
            return res.status(200).json({
                success: true,
                data: {
                    roomSrno,
                    messageCount: messages.length,
                    messages
                }
            });
        } catch (error) {
            logger.error(`세션 상태 조회 중 오류 - roomSrno: ${req.params.roomSrno}`, error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '세션 상태 조회 중 오류가 발생했습니다.'
            });
        }
    }

    /**
     * 전체 세션 목록 조회
     */
    async handleAllSessions(req, res) {
        try {
            const sessions = await this.redisService.getAllSessions(this.chatbotId);
            
            logger.debug('전체 세션 목록 조회 완료', { sessionCount: sessions.length });
            
            return res.status(200).json({
                success: true,
                data: {
                    totalSessions: sessions.length,
                    sessions: sessions
                }
            });
        } catch (error) {
            logger.error('전체 세션 목록 조회 중 오류', error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '전체 세션 목록 조회 중 오류가 발생했습니다.'
            });
        }
    }

    /**
     * 헬스체크
     */
    async healthCheck(req, res) {
        try {
            return res.status(200).json({
                success: true,
                message: 'GPT 서비스가 정상적으로 작동 중입니다.',
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('헬스체크 중 오류', error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '헬스체크 중 오류가 발생했습니다.'
            });
        }
    }
}

module.exports = GptController; 