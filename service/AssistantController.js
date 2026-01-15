const BaseAIController = require('./BaseAIController');
const AssistantService = require('./AssistantService');
const logger = require('../utils/logger');

class AssistantController extends BaseAIController {
    constructor() {
        const assistantService = new AssistantService();
        super(assistantService);
    }

    /**
     * 새 Thread 생성 및 Redis 업데이트
     * @param {string} roomSrno - 방 번호
     * @returns {Promise<string>} 새 thread ID
     */
    async createNewThread(roomSrno) {
        await this.redisService.deleteThreadId(roomSrno);
        const thread = await this.aiService.createThread();
        await this.redisService.setThreadId(roomSrno, thread.id);
        logger.info(`새 Thread 생성 완료 - roomSrno: ${roomSrno}, threadId: ${thread.id}`);
        return thread.id;
    }

    /**
     * roomSrno에 대한 스레드 조회 또는 생성
     * @param {string} roomSrno - 방 번호
     * @returns {Promise<string>} thread ID
     */
    async getOrCreateThread(roomSrno) {
        try {
            // Redis에서 기존 threadId 조회
            const existingThreadId = await this.redisService.getThreadId(roomSrno);

            if (existingThreadId) {
                // 기존 스레드가 실제로 존재하는지 확인
                try {
                    await this.aiService.getThread(existingThreadId);
                    logger.debug(`기존 스레드 사용 - roomSrno: ${roomSrno}, threadId: ${existingThreadId}`);
                    return existingThreadId;
                } catch (error) {
                    logger.warn(`기존 스레드를 찾을 수 없음 - threadId: ${existingThreadId}, 새 스레드 생성`);
                }
            }

            // 기존 스레드 없거나 유효하지 않으면 새로 생성
            return await this.createNewThread(roomSrno);
        } catch (error) {
            logger.error(`스레드 조회/생성 중 오류 - roomSrno: ${roomSrno}`, error.message);
            throw error;
        }
    }

    /**
     * Thread 충돌 에러 여부 확인
     * @param {Error} error - 에러 객체
     * @returns {boolean} thread 충돌 에러 여부
     */
    isActiveRunError(error) {
        const msg = error.message || '';
        return msg.includes("Can't add messages to thread_") && msg.includes("is active");
    }

    /**
     * Tool을 사용하지 않는 기본 Assistant 채팅 API
     */
    async handleBasicChat(req, res) {
        return super.handleChat(req, res, async (requestData, abortSignal) => {
            this.validateRequest(requestData, ['roomSrno']);

            const { roomSrno } = requestData;
            const { assistantId } = req.params;

            await this.aiService.initAssistant(assistantId);
            let threadId = await this.getOrCreateThread(roomSrno);

            try {
                const result = await this.aiService.createCompletion(requestData, threadId, abortSignal);
                logger.debug(`Assistant 채팅 처리 완료 - roomSrno: ${roomSrno}, threadId: ${threadId}`);
                return result;
            } catch (error) {
                // Active Run 에러인 경우 새 thread 생성 후 재시도
                if (this.isActiveRunError(error)) {
                    logger.warn(`Active Run 충돌 - 새 thread 생성 - roomSrno: ${roomSrno}`);
                    threadId = await this.createNewThread(roomSrno);
                    const result = await this.aiService.createCompletion(requestData, threadId, abortSignal);
                    return result;
                }
                throw error;
            }
        });
    }

    /**
     * 스레드 정보 조회
     */
    async getThreadInfo(req, res) {
        try {
            const { roomSrno } = req.params;
            
            this.validateRequest({ roomSrno }, ['roomSrno']);
            
            const threadId = await this.redisService.getThreadId(roomSrno);
            
            if (!threadId) {
                return res.status(404).json({
                    success: false,
                    message: '해당 방에 대한 스레드가 존재하지 않습니다.'
                });
            }
            
            const thread = await this.aiService.getThread(threadId);
            
            logger.debug(`스레드 정보 조회 완료 - roomSrno: ${roomSrno}, threadId: ${threadId}`);
            
            return res.status(200).json({
                success: true,
                data: {
                    roomSrno,
                    threadId,
                    thread
                }
            });
        } catch (error) {
            logger.error(`스레드 정보 조회 중 오류 - roomSrno: ${req.params.roomSrno}`, error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '스레드 정보 조회 중 오류가 발생했습니다.'
            });
        }
    }

    /**
     * 스레드 초기화
     */
    async clearThread(req, res) {
        try {
            const { roomSrno } = req.body;
            
            this.validateRequest({ roomSrno }, ['roomSrno']);
            
            await this.redisService.deleteThreadId(roomSrno);
            
            logger.info(`스레드 초기화 완료 - roomSrno: ${roomSrno}`);
            
            return res.status(200).json({
                success: true,
                message: '스레드가 초기화되었습니다.'
            });
        } catch (error) {
            logger.error(`스레드 초기화 중 오류 - roomSrno: ${req.body.roomSrno}`, error.message);
            
            res.status(500).json({
                success: false,
                error: error.message || '스레드 초기화 중 오류가 발생했습니다.'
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
                message: 'Assistant 서비스가 정상적으로 작동 중입니다.',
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

module.exports = AssistantController; 