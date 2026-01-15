const BaseRequestDto = require('./BaseRequestDto');

class GptRequestDto extends BaseRequestDto {
    constructor(data) {
        super(data);
        // GPT 특화 설정이 있다면 여기에 추가
        this.maxTokens = data.maxTokens || 1000; // GPT는 기본 1000 토큰
    }

    /**
     * GPT 전용 추가 유효성 검사
     * @returns {Object} 검사 결과
     */
    validateExtended() {
        const errors = [];
        
        // GPT 특화 검증 로직이 있다면 여기에 추가
        // 예: 특정 모델에 대한 검증, GPT 전용 파라미터 검증 등
        
        return {
            isValid: errors.length === 0,
            errors
        };
    }
}

module.exports = GptRequestDto; 