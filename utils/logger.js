/**
 * 환경별 로그 레벨 지원 통합 로깅 시스템
 */
class Logger {
    constructor() {
        // levels를 먼저 설정
        this.levels = {
            error: 0,
            warn: 1,
            info: 2,
            debug: 3
        };
        
        // levels 설정 후 logLevel 설정
        this.logLevel = this.getLogLevel();
    }

    /**
     * 환경변수에서 로그 레벨을 가져옴
     * @returns {string} 로그 레벨
     */
    getLogLevel() {
        const envLogLevel = process.env.LOG_LEVEL?.toLowerCase();
        const nodeEnv = process.env.NODE_ENV?.toLowerCase();
        
        // 환경변수에 LOG_LEVEL이 설정되어 있으면 그것을 사용
        if (envLogLevel && this.isValidLogLevel(envLogLevel)) {
            return envLogLevel;
        }
        
        // NODE_ENV에 따른 기본 로그 레벨 설정
        switch (nodeEnv) {
            case 'production':
                return 'warn';
            case 'development':
                return 'debug';
            case 'test':
                return 'error';
            default:
                return 'info';
        }
    }

    /**
     * 유효한 로그 레벨인지 확인
     * @param {string} level 로그 레벨
     * @returns {boolean} 유효성 여부
     */
    isValidLogLevel(level) {
        return this.levels && Object.keys(this.levels).includes(level);
    }

    /**
     * 로그 레벨이 출력 가능한지 확인
     * @param {string} level 확인할 로그 레벨
     * @returns {boolean} 출력 가능 여부
     */
    shouldLog(level) {
        return this.levels[level] <= this.levels[this.logLevel];
    }

    /**
     * 로그 메시지 포맷팅
     * @param {string} level 로그 레벨
     * @param {string} message 메시지
     * @param {any} data 추가 데이터
     * @returns {string} 포맷된 메시지
     */
    formatMessage(level, message, data) {
        const timestamp = new Date().toISOString();
        const upperLevel = level.toUpperCase();
        
        let formattedMessage = `[${timestamp}] [${upperLevel}] ${message}`;
        
        if (data !== null && data !== undefined) {
            if (typeof data === 'object') {
                formattedMessage += ` ${JSON.stringify(data)}`;
            } else {
                formattedMessage += ` ${data}`;
            }
        }
        
        return formattedMessage;
    }

    /**
     * 에러 로그 출력
     * @param {string} message 메시지
     * @param {any} data 추가 데이터
     */
    error(message, data = null) {
        if (this.shouldLog('error')) {
            console.error(this.formatMessage('error', message, data));
        }
    }

    /**
     * 경고 로그 출력
     * @param {string} message 메시지
     * @param {any} data 추가 데이터
     */
    warn(message, data = null) {
        if (this.shouldLog('warn')) {
            console.warn(this.formatMessage('warn', message, data));
        }
    }

    /**
     * 정보 로그 출력
     * @param {string} message 메시지
     * @param {any} data 추가 데이터
     */
    info(message, data = null) {
        if (this.shouldLog('info')) {
            console.log(this.formatMessage('info', message, data));
        }
    }

    /**
     * 디버그 로그 출력
     * @param {string} message 메시지
     * @param {any} data 추가 데이터
     */
    debug(message, data = null) {
        if (this.shouldLog('debug')) {
            console.log(this.formatMessage('debug', message, data));
        }
    }
}

// 싱글톤 인스턴스 생성
const logger = new Logger();

module.exports = logger; 