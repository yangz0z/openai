const redisClient = require('../client/redisClient');
const logger = require('../utils/logger');

class RedisService {
    constructor() {
        this.redis = redisClient.getClient();
        
        // 설정값
        this.maxMessagesPerSession = 50; // 세션당 최대 메시지 수
        // TTL 정책 비활성화 - 24시간 이후에도 대화 지속 가능
        // this.sessionTTL = 24 * 60 * 60; // 24시간 (초)

        // Rate Limit 설정 (분당 호출 횟수)
        this.requestsPerMinute = parseInt(process.env.REQUESTS_PER_MINUTE || 60);
    }

    /**
     * Redis 연결 상태 확인
     */
    isRedisReady() {
        return redisClient.isReady();
    }

    /**
     * 세션 키 생성
     * @param {string} sessionId - 세션 ID (roomSrno, userId 등)
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {string} Redis 키
     */
    getSessionKey(sessionId, prefix = 'session') {
        return `${prefix}:messages:${sessionId}`;
    }

    /**
     * 세션 메타데이터 키 생성
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {string} Redis 키
     */
    getSessionMetaKey(sessionId, prefix = 'session') {
        return `${prefix}:meta:${sessionId}`;
    }

    /**
     * 세션 히스토리 조회
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {Array} 메시지 배열
     */
    async getSessionHistory(sessionId, prefix = 'session') {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다. 빈 배열을 반환합니다.');
                return [];
            }

            const sessionKey = this.getSessionKey(sessionId, prefix);
            const messages = await this.redis.lRange(sessionKey, 0, -1);
            
            // 마지막 활동 시간 업데이트
            await this.updateSessionActivity(sessionId, prefix);
            
            const parsedMessages = messages.map(msg => JSON.parse(msg));
            
            return parsedMessages;
        } catch (error) {
            logger.error(`세션 히스토리 조회 중 오류 - sessionId: ${sessionId}`, error.message);
            return [];
        }
    }

    /**
     * 세션 활동 시간 업데이트
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     */
    async updateSessionActivity(sessionId, prefix = 'session') {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다. 활동 시간 업데이트 건너뜀');
                return;
            }

            const metaKey = this.getSessionMetaKey(sessionId, prefix);
            
            const now = Date.now();
            await this.redis.hSet(metaKey, 'lastActivity', now.toString());
            
            // TTL 정책 비활성화 - 세션이 자동으로 만료되지 않음
            // await this.redis.expire(metaKey, this.sessionTTL);
            // await this.redis.expire(sessionKey, this.sessionTTL);
        } catch (error) {
            logger.error(`세션 활동 시간 업데이트 중 오류 - sessionId: ${sessionId}`, error.message);
        }
    }

    async addToAllMessages(userMessage, assistantMessage, sessionId, prefix) {
        await this.addToSessionHistory(sessionId, userMessage, prefix);
        await this.addToSessionHistory(sessionId, assistantMessage, prefix);
    }

    /**
     * 세션 히스토리에 메시지 추가
     * @param {string} sessionId - 세션 ID
     * @param {Object} message - 메시지 객체
     * @param {string} prefix - 키 접두사 (기본: 'session')
     */
    async addToSessionHistory(sessionId, message, prefix = 'session') {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다. 메시지를 저장할 수 없습니다.');
                return;
            }

            const sessionKey = this.getSessionKey(sessionId, prefix);
            const metaKey = this.getSessionMetaKey(sessionId, prefix);
            
            // 메시지 추가
            await this.redis.rPush(sessionKey, JSON.stringify(message));

            // 메시지 수 제한
            const messageCount = await this.redis.lLen(sessionKey);
            
            if (messageCount > this.maxMessagesPerSession) {
                logger.debug(`메시지 수 제한 초과, 정리 작업 시작 - sessionId: ${sessionId}`);
                
                // 시스템 메시지 보존을 위해 전체 메시지 조회
                const allMessages = await this.redis.lRange(sessionKey, 0, -1);
                const parsedMessages = allMessages.map(msg => JSON.parse(msg));
                
                const systemMessages = parsedMessages.filter(msg => msg.role === 'system');
                const nonSystemMessages = parsedMessages.filter(msg => msg.role !== 'system');
                
                // 최근 메시지만 유지
                const keepCount = this.maxMessagesPerSession - systemMessages.length;
                const recentMessages = nonSystemMessages.slice(-keepCount);
                
                // 리스트 재구성
                await this.redis.del(sessionKey);
                
                const finalMessages = [...systemMessages, ...recentMessages];

                if (finalMessages.length > 0) {
                    await this.redis.rPush(sessionKey, ...finalMessages.map(msg => JSON.stringify(msg)));
                }
            }
            
            // 메타데이터 업데이트
            const finalCount = await this.redis.lLen(sessionKey);
            await this.redis.hSet(metaKey, {
                'messageCount': finalCount,
                'lastActivity': Date.now().toString()
            });

            logger.debug(`메시지 추가 완료 - sessionId: ${sessionId}, 총 메시지 수: ${finalCount}`);
            
            // TTL 정책 비활성화 - 세션이 자동으로 만료되지 않음
            // await this.redis.expire(sessionKey, this.sessionTTL);
            // await this.redis.expire(metaKey, this.sessionTTL);
            
        } catch (error) {
            logger.error(`세션 히스토리에 메시지 추가 중 오류 - sessionId: ${sessionId}`, error.message);
        }
    }

    /**
     * 세션 히스토리 초기화
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     */
    async clearSessionHistory(sessionId, prefix = 'session') {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return;
            }

            const sessionKey = this.getSessionKey(sessionId, prefix);
            const metaKey = this.getSessionMetaKey(sessionId, prefix);
            
            await this.redis.del(sessionKey);
            await this.redis.del(metaKey);
            
            logger.info(`세션 히스토리 초기화 완료 - sessionId: ${sessionId}`);
        } catch (error) {
            logger.error(`세션 히스토리 초기화 중 오류 - sessionId: ${sessionId}`, error.message);
        }
    }

    /**
     * 모든 세션 히스토리 조회 (디버깅용)
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {Object} 세션 정보 요약
     */
    async getAllSessions(prefix = 'session') {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return {};
            }

            const sessionKeys = await this.redis.keys(`${prefix}:messages:*`);
            const sessions = {};
            
            for (const sessionKey of sessionKeys) {
                const sessionId = sessionKey.replace(`${prefix}:messages:`, '');
                const metaKey = this.getSessionMetaKey(sessionId, prefix);
                
                const messageCount = await this.redis.lLen(sessionKey);
                const metaData = await this.redis.hGetAll(metaKey);
                const messages = await this.redis.lRange(sessionKey, 0, -1);
                
                sessions[sessionId] = {
                    messageCount,
                    lastActivity: metaData.lastActivity ? parseInt(metaData.lastActivity) : null,
                    messages: messages.map(msg => JSON.parse(msg))
                };
            }

            const sessionSummary = Object.entries(sessions).map(([roomSrno, sessionData]) => ({
                roomSrno,
                messageCount: sessionData.messageCount,
                lastActivity: sessionData.lastActivity ? new Date(sessionData.lastActivity).toISOString() : null,
                timeSinceLastActivity: sessionData.lastActivity ? Math.floor((Date.now() - sessionData.lastActivity) / 1000) : null
            }));
            
            return sessionSummary;
        } catch (error) {
            logger.error('전체 세션 조회 중 오류', error.message);
            return {};
        }
    }

    /**
     * 만료된 세션 정리 (TTL 비활성화로 인해 현재 사용하지 않음)
     * @param {string} prefix - 키 접두사 (기본: 'session')
     */
    async cleanupExpiredSessions(prefix = 'session') {
        try {
            if (!this.isRedisReady()) return;

            // TTL 정책 비활성화로 인해 이 메서드는 현재 사용하지 않음
            // 필요시 수동으로 오래된 세션을 정리할 수 있음
            
            const sessionKeys = await this.redis.keys(`${prefix}:messages:*`);
            const now = Date.now();
            const expiredSessions = [];
            
            for (const sessionKey of sessionKeys) {
                const sessionId = sessionKey.replace(`${prefix}:messages:`, '');
                const metaKey = this.getSessionMetaKey(sessionId, prefix);
                const lastActivity = await this.redis.hGet(metaKey, 'lastActivity');
                
                if (lastActivity && (now - parseInt(lastActivity)) > (this.sessionTTL * 1000)) {
                    expiredSessions.push(sessionId);
                    await this.redis.del(sessionKey);
                    await this.redis.del(metaKey);
                }
            }
            
            if (expiredSessions.length > 0) {
                logger.info(`만료된 세션 정리 완료`, { count: expiredSessions.length, sessions: expiredSessions });
            }
        } catch (error) {
            logger.error('만료된 세션 정리 중 오류', error.message);
        }
    }

    /**
     * 세션 존재 여부 확인
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {boolean} 세션 존재 여부
     */
    async sessionExists(sessionId, prefix = 'session') {
        try {
            if (!this.isRedisReady()) return false;

            const sessionKey = this.getSessionKey(sessionId, prefix);
            const exists = await this.redis.exists(sessionKey);
            return exists > 0;
        } catch (error) {
            logger.error(`세션 존재 여부 확인 중 오류 - sessionId: ${sessionId}`, error.message);
            return false;
        }
    }

    /**
     * 세션 메시지 수 조회
     * @param {string} sessionId - 세션 ID
     * @param {string} prefix - 키 접두사 (기본: 'session')
     * @returns {number} 메시지 수
     */
    async getSessionMessageCount(sessionId, prefix = 'session') {
        try {
            if (!this.isRedisReady()) return 0;

            const sessionKey = this.getSessionKey(sessionId, prefix);
            return await this.redis.lLen(sessionKey);
        } catch (error) {
            logger.error(`세션 메시지 수 조회 중 오류 - sessionId: ${sessionId}`, error.message);
            return 0;
        }
    }

    /**
     * 분당 호출 횟수 제한 체크 (Rate Limiting)
     * @param {string} roomSrno - 채팅방 일련번호
     * @returns {Promise<Object>} { allowed: boolean, remaining: number, resetAt: number }
     */
    async checkRateLimit(roomSrno) {
        try {
            if (!this.isRedisReady()) {
                return { allowed: true, remaining: this.requestsPerMinute };
            }
            const rateLimitKey = `ratelimit:room:${roomSrno}`;
            // 현재 요청 수 증가
            const currentCount = await this.redis.incr(rateLimitKey);
            // 첫 요청이면 TTL 설정 (60초)
            if (currentCount === 1) {
                await this.redis.expire(rateLimitKey, 60);
            }
            // 제한 초과 여부 확인
            const isAllowed = currentCount <= this.requestsPerMinute;
            const remaining = Math.max(0, this.requestsPerMinute - currentCount);

            // TTL 조회 (리셋 시간 계산)
            const ttl = await this.redis.ttl(rateLimitKey);
            const resetAt = Date.now() + (ttl * 1000);

            if (!isAllowed) {
                logger.warn(`Rate limit 초과 - identifier: ${roomSrno}`, {currentCount, limit: this.requestsPerMinute, resetIn: ttl});
            }

            return {
                allowed: isAllowed,
                remaining,
                resetAt,
                limit: this.requestsPerMinute,
                current: currentCount
            };
        } catch (error) {
            logger.error(`Rate limit 체크 중 오류 - identifier: ${roomSrno}`, error.message);
            return { allowed: true, remaining: this.requestsPerMinute, fallback: true };
        }
    }

    /**
     * 현재 Rate Limit 상태 조회 (증가시키지 않음)
     * @param {string} identifier - 식별자
     * @returns {Promise<Object>} Rate limit 상태
     */
    async getRateLimitStatus(identifier) {
        try {
            if (!this.isRedisReady()) {
                return { current: 0, remaining: this.requestsPerMinute, limit: this.requestsPerMinute };
            }

            const rateLimitKey = `ratelimit:${identifier}`;
            const currentCount = await this.redis.get(rateLimitKey) || 0;
            const remaining = Math.max(0, this.requestsPerMinute - parseInt(currentCount));
            const ttl = await this.redis.ttl(rateLimitKey);

            return {
                current: parseInt(currentCount),
                remaining,
                limit: this.requestsPerMinute,
                resetIn: ttl > 0 ? ttl : 0
            };
        } catch (error) {
            logger.error(`Rate limit 상태 조회 중 오류 - identifier: ${identifier}`, error.message);
            return { current: 0, remaining: this.requestsPerMinute, limit: this.requestsPerMinute };
        }
    }

    /**
     * roomSrno에 대한 threadId 조회
     * @param {string} roomSrno - 방 번호
     * @returns {string|null} threadId 또는 null
     */
    async getThreadId(roomSrno) {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return null;
            }

            const threadKey = `thread:${roomSrno}`;
            const threadId = await this.redis.get(threadKey);
            
            if (threadId) {
                logger.debug(`스레드 ID 조회 성공 - roomSrno: ${roomSrno}, threadId: ${threadId}`);
                // 마지막 사용 시간 업데이트
                await this.redis.hSet(`thread:meta:${roomSrno}`, 'lastUsed', Date.now().toString());
            }
            
            return threadId;
        } catch (error) {
            logger.error(`스레드 ID 조회 중 오류 - roomSrno: ${roomSrno}`, error.message);
            return null;
        }
    }

    /**
     * roomSrno에 대한 threadId 저장
     * @param {string} roomSrno - 방 번호
     * @param {string} threadId - OpenAI Thread ID
     */
    async setThreadId(roomSrno, threadId) {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return;
            }

            const threadKey = `thread:${roomSrno}`;
            const metaKey = `thread:meta:${roomSrno}`;
            
            // threadId 저장
            await this.redis.set(threadKey, threadId);
            
            // 메타데이터 저장
            await this.redis.hSet(metaKey, {
                'createdAt': Date.now().toString(),
                'lastUsed': Date.now().toString(),
                'roomSrno': roomSrno
            });
            
            logger.debug(`스레드 ID 저장 성공 - roomSrno: ${roomSrno}, threadId: ${threadId}`);
            
        } catch (error) {
            logger.error(`스레드 ID 저장 중 오류 - roomSrno: ${roomSrno}`, error.message);
        }
    }

    /**
     * roomSrno에 대한 threadId 삭제
     * @param {string} roomSrno - 방 번호
     */
    async deleteThreadId(roomSrno) {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return;
            }

            const threadKey = `thread:${roomSrno}`;
            const metaKey = `thread:meta:${roomSrno}`;
            
            await this.redis.del(threadKey);
            await this.redis.del(metaKey);
            
            logger.info(`스레드 ID 삭제 성공 - roomSrno: ${roomSrno}`);
            
        } catch (error) {
            logger.error(`스레드 ID 삭제 중 오류 - roomSrno: ${roomSrno}`, error.message);
        }
    }

    /**
     * 모든 Thread 정보 조회 (디버깅용)
     * @returns {Array} Thread 정보 배열
     */
    async getAllThreads() {
        try {
            if (!this.isRedisReady()) {
                logger.warn('Redis 연결이 준비되지 않았습니다.');
                return [];
            }

            const threadKeys = await this.redis.keys('thread:*');
            const metaKeys = threadKeys.filter(key => !key.includes(':meta:'));
            
            const threads = [];
            
            for (const threadKey of metaKeys) {
                const roomSrno = threadKey.replace('thread:', '');
                const threadId = await this.redis.get(threadKey);
                const metaKey = `thread:meta:${roomSrno}`;
                const metadata = await this.redis.hGetAll(metaKey);
                
                threads.push({
                    roomSrno,
                    threadId,
                    ...metadata
                });
            }
            
            return threads;
        } catch (error) {
            logger.error('모든 스레드 조회 중 오류', error.message);
            return [];
        }
    }
}

module.exports = RedisService; 