const cron = require('node-cron');
const RedisService = require('./RedisService');
const logger = require('../utils/logger');

class ThreadCleanupScheduler {
    constructor() {
        this.redisService = new RedisService();
        this.isRunning = false;
    }

    /**
     * 매일 새벽 1시에 실행되는 스케줄러 시작
     */
    start() {
        // '0 1 * * *' = 매일 새벽 1시 0분 0초
        const cronExpression = '0 1 * * *';

        cron.schedule(cronExpression, async () => {
            await this.cleanupThreadKeys();
        }, {
            timezone: 'Asia/Seoul'
        });

        logger.info(`Thread 정리 스케줄러 가동됨 - 매일 새벽 1시 (Asia/Seoul) 실행`);
    }

    /**
     * 수동으로 정리 작업 실행 (테스트 및 관리용)
     */
    async executeNow() {
        logger.info('수동 Thread 정리 작업 실행');
        await this.cleanupThreadKeys();
    }

  /**
   * thread:로 시작하는 모든 Redis 키 제거
   */
  async cleanupThreadKeys() {
    if (this.isRunning) {
      logger.warn('Thread 정리 작업이 이미 실행 중입니다. 중복 실행 방지');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      if (!this.redisService.isRedisReady()) {
        logger.warn('Redis 연결이 준비되지 않았습니다. Thread 정리 작업 건너뜀');
        return;
      }

      logger.info('Thread 정리 작업 시작');

      // thread:로 시작하는 모든 키 조회
      const threadKeys = await this.redisService.redis.keys('thread:*');

      if (threadKeys.length === 0) {
        logger.info('삭제할 Thread 키가 없습니다');
        return;
      }

      logger.info(`총 ${threadKeys.length}개의 Thread 키 발견`);

      // 배치 삭제 (성능 최적화)
      const batchSize = 100;
      let deletedCount = 0;

      for (let i = 0; i < threadKeys.length; i += batchSize) {
        const batch = threadKeys.slice(i, i + batchSize);
        const result = await this.redisService.redis.del(batch);
        deletedCount += result;
      }

      const duration = Date.now() - startTime;
      logger.info(`Thread 정리 작업 완료 - 삭제된 키: ${deletedCount}개, 소요시간: ${duration}ms`);

    } catch (error) {
      logger.error('Thread 정리 작업 중 오류 발생', error.message);
    } finally {
      this.isRunning = false;
    }
  }
}

module.exports = ThreadCleanupScheduler;
