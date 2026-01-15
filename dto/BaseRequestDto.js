/**
 * AI 서비스들의 공통 요청 DTO
 */
class BaseRequestDto {
    constructor(data) {
        this.messages = data.messages || [];
        this.model = data.model || 'gpt-4o-mini';
        this.maxTokens = data.maxTokens || 1000;
        this.temperature = data.temperature || 0.7;
        this.topP = data.topP || 1;
        this.frequencyPenalty = data.frequencyPenalty || 0;
        this.presencePenalty = data.presencePenalty || 0;
        this.stop = data.stop || null;
        this.stream = data.stream || false;
        
        // Assistant 전용 필드들 (옵션)
        this.tools = data.tools || null;
        this.toolChoice = data.toolChoice || 'auto';
    }

    /**
     * 공통 유효성 검사
     * @returns {Object} 검사 결과
     */
    validate() {
        const errors = [];

        if (!this.messages || this.messages.length === 0) {
            errors.push('메시지는 필수입니다.');
        }

        if (!this.model) {
            errors.push('모델명은 필수입니다.');
        }

        if (this.maxTokens < 1 || this.maxTokens > 4000) {
            errors.push('maxTokens는 1에서 4000 사이여야 합니다.');
        }

        if (this.temperature < 0 || this.temperature > 2) {
            errors.push('temperature는 0에서 2 사이여야 합니다.');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * OpenAI 형식으로 변환
     * @returns {Object} OpenAI API 형식의 요청 객체
     */
    toOpenAIFormat() {
        const format = {
            messages: this.messages,
            model: this.model,
            max_tokens: this.maxTokens,
            temperature: this.temperature,
            top_p: this.topP,
            frequency_penalty: this.frequencyPenalty,
            presence_penalty: this.presencePenalty,
            stop: this.stop,
            stream: this.stream
        };

        // tools가 있는 경우에만 추가 (Assistant API용)
        if (this.tools && this.tools.length > 0) {
            format.tools = this.tools;
            format.tool_choice = this.toolChoice;
        }

        return format;
    }

    /**
     * 서브클래스에서 추가 유효성 검사를 수행할 수 있도록 하는 확장 포인트
     * @returns {Object} 추가 검사 결과
     */
    validateExtended() {
        return {
            isValid: true,
            errors: []
        };
    }

    /**
     * 전체 유효성 검사 (기본 + 확장)
     * @returns {Object} 최종 검사 결과
     */
    validateAll() {
        const baseValidation = this.validate();
        const extendedValidation = this.validateExtended();
        
        return {
            isValid: baseValidation.isValid && extendedValidation.isValid,
            errors: [...baseValidation.errors, ...extendedValidation.errors]
        };
    }
}

module.exports = BaseRequestDto; 