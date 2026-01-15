const axios = require('axios');
const logger = require('../utils/logger');

class FlowApiService {
    constructor() {
        this.apiUrl = process.env.FLOW_API_ENDPOINT;
        this.apiKey = process.env.FLOW_API_KEY;
        this.cntsCrtcKey = process.env.CNTS_CRTC_KEY;
    }

    /**
     * 객체의 키를 카멜케이스에서 대문자 스네이크케이스로 변환
     */
    convertKeysToSnakeCase(obj) {
        const converted = {};
        for (const [key, value] of Object.entries(obj)) {
            const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter}`).toUpperCase();
            converted[snakeKey] = value;
        }
        return converted;
    }

    /**
     * 플로우 API에 전송할 양식으로 변환
     * @param requestData - 요청값
     * @param message - 채팅 메세지
     * @param file - 파일 정보 (선택사항)
     */
    convertFlowData(requestData, message, file = null) {
        // 메시지 컨텐츠 구성
        const contents = [{
            component: "description",
            text: message
        }];

        if (file && file.fileName) {
            contents.push({
                component: "search_file",
                fileName: file.fileName,
                fileId: file.fileId,
                score: file.score
            });
        }

        // 객체를 직접 생성하여 더 안전하고 효율적으로 처리
        const MSG_JSON = {
            lines: [{
                cards: [{
                    contents: contents
                }]
            }],
            generic:[
              {
                text: "❌ 중지하기",
                buttonEvent: "chatgpt",
                messageCode: "STOP"
              },
              {
                text: "📖 사용법",
                buttonEvent: "chatgpt",
                messageCode: "MANUAL"
              }
            ]
        };
        const convertedSnakeUpperCase = this.convertKeysToSnakeCase(requestData);
        return { MSG_JSON, ...convertedSnakeUpperCase };
    }

    /**
     * 플로우 API로 데이터 전송
     * @param {Object} responseData - 전송할 데이터
     * @param {string} message - 응답 메시지
     * @param {Object} file - 파일 정보 (선택사항)
     * @returns {Promise<Object>} API 응답
     */
    async sendToChatbotResponseApi(requestData, message, file = null) {
        const convertedData = this.convertFlowData(requestData, message, file);
        const flowRequestFormat = {
            "JSONData":
                {
                    API_KEY: this.apiKey,
                    CNTS_CRTC_KEY: this.cntsCrtcKey,
                    REQ_DATA: convertedData
                }
        }

        try {
            logger.debug(`Flow API 전송 시작 - roomSrno: ${requestData.roomSrno}`, {
                messageLength: message?.length,
                chatbotId: requestData.chatbotId
            });

            const response = await axios.post(
                this.apiUrl,
                flowRequestFormat,
                { 'Content-Type': 'application/json' }
            );

            logger.info(`Flow API 전송 성공 - roomSrno: ${requestData.roomSrno}`, {
                status: response.status,
                chatbotId: requestData.chatbotId
            });

            return response.data;
        } catch (error) {
            logger.error(`Flow API 전송 중 오류 발생 - roomSrno: ${requestData.roomSrno}`, {
                error: error.message,
                chatbotId: requestData.chatbotId,
                url: this.apiUrl
            });
            throw new Error(`FLOW API 전송 실패: ${error.message}`);
        }
    }
}

module.exports = FlowApiService;
