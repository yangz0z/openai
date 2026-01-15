const openaiClient = require('../client/openaiClient');
const GptRequestDto = require('../dto/GptRequestDto');
const GptResponseDto = require('../dto/GptResponseDto');
const logger = require('../utils/logger');
const CHATBOT_MESSAGES = require('../dictonary/messages');

class GptService {
    constructor() {
        this.client = openaiClient;
    }

    /**
     * GPT API 호출
     * @param {Object} requestData - 요청 데이터
     * @param {Array} sessionMessages - 기존 세션 메시지 (외부에서 전달)
     * @returns {Promise<Object>} GPT 응답과 어시스턴트 메시지를 포함한 객체
     */
    async createCompletion(requestData, sessionMessages = [], abortSignal) {
        try {
            const { roomSrno, text } = requestData;
            
            logger.debug(`GPT 완성 요청 시작 - roomSrno: ${roomSrno}`, { 
                textLength: text?.length,
                sessionMessageCount: sessionMessages?.length || 0
            });
            
            if (!roomSrno) {
                throw new Error('roomSrno는 필수 항목입니다.');
            }

            // 시스템 프롬프트
            let instrunctionMessage = {};
            const instruction = CHATBOT_MESSAGES.INSTRUCTION.CHATGPT;
            if (instruction) {
              instrunctionMessage = { role: 'system', content: instruction };
            }

            // 새로운 사용자 메시지 생성
            const newUserMessage = { role: 'user', content: text };

            // 전체 메시지 배열 구성 (세션 히스토리 + 새 메시지)
            const allMessages = [instrunctionMessage, ...sessionMessages, newUserMessage];
            
            // 요청 데이터 구성
            const gptRequestData = {
                ...requestData,
                messages: allMessages
            };
            
            const gptRequest = new GptRequestDto(gptRequestData);
            const validation = gptRequest.validateAll();

            if (!validation.isValid) {
                throw new Error(`요청 데이터 검증 실패: ${validation.errors.join(', ')}`);
            }

            // OpenAI API 호출
            const response = await this.client.chat.completions.create(
                gptRequest.toOpenAIFormat(),
                { signal: abortSignal }
            );

            // 응답을 DTO로 변환
            const gptResponse = new GptResponseDto(response);
            
            // GPT 응답 메시지 생성
            const assistantMessage = {
                role: 'assistant',
                content: gptResponse.getFirstChoiceContent()
            };
            
            logger.info(`GPT 완성 성공 - roomSrno: ${roomSrno}`, {
                responseLength: assistantMessage.content?.length,
                tokensUsed: response.usage?.total_tokens
            });
            
            // 세션에 추가할 메시지들과 응답을 함께 반환
            return {
                response: gptResponse,
                userMessage: newUserMessage,
                assistantMessage: assistantMessage
            };
        } catch (error) {
            if (error.name === 'AbortError') {
                logger.info(`GPT 요청 중단됨 - roomSrno: ${requestData.roomSrno}`);
                return {
                    response: {
                        choices: [{
                            message: { role: 'assistant', content: '요청이 중단되었습니다.' },
                            finish_reason: 'stop'
                        }]
                    }
                };
            }
            
            logger.error(`GPT 완성 중 오류 발생 - roomSrno: ${requestData.roomSrno}`, error.message);
            throw error;
        }
    }

    async testCompletion() {
        const testData = {
            "messages": [
                {
                    "role": "user",
                    "content": "임진왜란은 언제 일어났어?"
                },
                {
                    "role": "assistant",
                    "content": "임진왜란은 1592년부터 1598년까지 일어난 전쟁입니다. 일본의 도요토미 히데요시가 조선을 침략하면서 시작되었고, 이는 조선과 명나라의 연합군이 일본군과 싸우는 형태로 진행되었습니다. 이 전쟁은 조선 역사에 큰 영향을 미쳤습니다."
                },
                {
                    "role": "user",
                    "content": "임진왜란의 주요 전투는 무엇이 있어?"
                }
            ]
        }
        const gptRequest = new GptRequestDto(testData);
        const response = await this.client.chat.completions.create(
            gptRequest.toOpenAIFormat()
        );
        return new GptResponseDto(response);
    }
}

module.exports = GptService;