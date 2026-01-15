/**
 * AI 서비스들의 공통 응답 DTO
 */
class BaseResponseDto {
    constructor(openAIResponse) {
        this.id = openAIResponse.id;
        this.object = openAIResponse.object;
        this.created = openAIResponse.created;
        this.model = openAIResponse.model;
        this.choices = this._mapChoices(openAIResponse.choices);
        this.usage = this._mapUsage(openAIResponse.usage);
        this.systemFingerprint = openAIResponse.system_fingerprint;
        
        // Assistant 전용 필드 (옵션)
        this.toolsUsed = this._extractToolsUsed();
    }

    /**
     * 선택지(choices) 매핑
     * @param {Array} choices - OpenAI 응답의 choices
     * @returns {Array} 매핑된 선택지 배열
     */
    _mapChoices(choices) {
        if (!choices) return [];
        
        return choices.map(choice => ({
            index: choice.index,
            message: {
                role: choice.message.role,
                content: choice.message.content,
                // Assistant API의 tool_calls 지원
                toolCalls: choice.message.tool_calls || null
            },
            finishReason: choice.finish_reason,
            logprobs: choice.logprobs
        }));
    }

    /**
     * 사용량(usage) 매핑
     * @param {Object} usage - OpenAI 응답의 usage
     * @returns {Object} 매핑된 사용량 객체
     */
    _mapUsage(usage) {
        if (!usage) {
            return {
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0
            };
        }
        
        return {
            promptTokens: usage.prompt_tokens || 0,
            completionTokens: usage.completion_tokens || 0,
            totalTokens: usage.total_tokens || 0
        };
    }

    /**
     * 사용된 도구들 추출 (Assistant API용)
     * @returns {Array} 사용된 도구 목록
     */
    _extractToolsUsed() {
        const tools = [];
        
        if (this.choices && this.choices.length > 0) {
            this.choices.forEach(choice => {
                if (choice.message.toolCalls) {
                    choice.message.toolCalls.forEach(toolCall => {
                        if (toolCall.function) {
                            tools.push({
                                name: toolCall.function.name,
                                arguments: toolCall.function.arguments
                            });
                        }
                    });
                }
            });
        }
        
        return tools;
    }

    /**
     * 첫 번째 선택지의 내용 반환
     * @returns {string|null} 응답 내용
     */
    getFirstChoiceContent() {
        if (this.choices && this.choices.length > 0) {
            return this.choices[0].message.content;
        }
        return null;
    }

    /**
     * 전체 토큰 사용량 반환
     * @returns {number} 총 토큰 수
     */
    getTotalTokens() {
        return this.usage ? this.usage.totalTokens : 0;
    }

    /**
     * 도구 사용 여부 확인
     * @returns {boolean} 도구 사용 여부
     */
    hasToolsUsed() {
        return this.toolsUsed && this.toolsUsed.length > 0;
    }

    /**
     * JSON 형태로 변환
     * @returns {Object} JSON 객체
     */
    toJSON() {
        const baseJson = {
            id: this.id,
            object: this.object,
            created: this.created,
            model: this.model,
            choices: this.choices,
            usage: this.usage,
            systemFingerprint: this.systemFingerprint
        };

        // Assistant 전용 필드가 있으면 포함
        if (this.hasToolsUsed()) {
            baseJson.toolsUsed = this.toolsUsed;
        }

        return baseJson;
    }

    /**
     * 서브클래스에서 추가 처리를 할 수 있는 확장 포인트
     * @returns {Object} 추가 처리 결과
     */
    processExtended() {
        return {};
    }
}

module.exports = BaseResponseDto; 