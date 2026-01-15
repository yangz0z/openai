const BaseResponseDto = require('./BaseResponseDto');

class AssistantResponseDto extends BaseResponseDto {
    constructor(openAIResponse) {
        super(openAIResponse);
        // Assistant 전용 처리는 이미 BaseResponseDto에서 toolsUsed로 처리됨
    }

    /**
     * Assistant 전용 추가 처리
     * @returns {Object} 처리 결과
     */
    processExtended() {
        // Assistant 특화 후처리 로직
        const result = {
            hasToolsUsed: this.hasToolsUsed(),
            toolCount: this.toolsUsed.length
        };
        
        return result;
    }

    /**
     * 사용된 도구 목록을 문자열로 반환
     * @returns {string} 사용된 도구 목록
     */
    getToolsUsedSummary() {
        if (!this.hasToolsUsed()) {
            return '사용된 도구 없음';
        }
        
        const toolNames = this.toolsUsed.map(tool => tool.name);
        return `사용된 도구: ${toolNames.join(', ')}`;
    }
}

module.exports = AssistantResponseDto; 