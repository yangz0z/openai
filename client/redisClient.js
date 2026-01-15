const { createClient } = require('redis');
const logger = require('../utils/logger');

class RedisClient {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.isInitialized = false;
    }

    async initialize() {
        if (this.isInitialized) {
            return this.client;
        }

        try {
            this.client = createClient({
                url: process.env.REDIS_URL || 'redis://localhost:6379',
                password: process.env.REDIS_PASS || undefined,
                socket: {
                    connectTimeout: 10000,
                    lazyConnect: true
                }
            });

            // 연결 이벤트 리스너
            this.client.on('connect', () => {
                logger.info('Redis 연결 시도 중...');
            });

            this.client.on('ready', () => {
                this.isConnected = true;
                logger.info('Redis 연결 성공');
            });

            this.client.on('error', (err) => {
                this.isConnected = false;
                logger.error('Redis 연결 오류', err.message);
            });

            this.client.on('end', () => {
                this.isConnected = false;
                logger.info('Redis 연결 종료');
            });

            await this.client.connect();
            this.isInitialized = true;
            logger.info('Redis 클라이언트 초기화 완료');
            
            return this.client;
        } catch (error) {
            logger.error('Redis 초기화 실패', error.message);
            throw error;
        }
    }

    getClient() {
        return this.client;
    }

    isReady() {
        return this.isConnected && this.client && this.client.isReady;
    }

    async disconnect() {
        if (this.client) {
            await this.client.disconnect();
            this.isConnected = false;
            this.isInitialized = false;
            logger.info('Redis 연결 해제됨');
        }
    }
}

// 싱글톤 인스턴스 생성
const redisClient = new RedisClient();

// 자동 초기화
redisClient.initialize().catch(err => {
    logger.error('Redis 자동 초기화 실패', err.message);
});

module.exports = redisClient; 