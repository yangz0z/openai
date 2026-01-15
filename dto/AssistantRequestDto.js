const BaseRequestDto = require('./BaseRequestDto');

class AssistantRequestDto extends BaseRequestDto {
    constructor(data) {
        super(data);
        // Assistant 특화 설정
        this.maxTokens = data.maxTokens || 1500; // Assistant는 기본 1500 토큰
        
        // Assistant API 전용 필드들은 이미 BaseRequestDto에서 처리됨
        // this.tools, this.toolChoice는 베이스에서 처리
    }

    /**
     * Assistant 전용 추가 유효성 검사
     * @returns {Object} 검사 결과
     */
    validateExtended() {
        const errors = [];
        
        // Assistant 특화 검증 로직
        if (this.tools && !Array.isArray(this.tools)) {
            errors.push('tools는 배열이어야 합니다.');
        }
        
        if (this.toolChoice && typeof this.toolChoice !== 'string' && typeof this.toolChoice !== 'object') {
            errors.push('toolChoice는 문자열 또는 객체여야 합니다.');
        }
        
        return {
            isValid: errors.length === 0,
            errors
        };
    }
}

module.exports = AssistantRequestDto; 