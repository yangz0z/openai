const BaseResponseDto = require('./BaseResponseDto');

class GptResponseDto extends BaseResponseDto {
    constructor(openAIResponse) {
        super(openAIResponse);
        // GPT 특화 처리가 있다면 여기에 추가
    }

    /**
     * GPT 전용 추가 처리
     * @returns {Object} 처리 결과
     */
    processExtended() {
        // GPT 특화 후처리 로직이 있다면 여기에 추가
        // 예: 특정 GPT 모델의 응답 형식 변환 등
        return {};
    }
}

module.exports = GptResponseDto; 