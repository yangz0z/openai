const client = require('../client/openaiClient');
const AssistantRequestDto = require('../dto/AssistantRequestDto');
const AssistantResponseDto = require('../dto/AssistantResponseDto');
const logger = require('../utils/logger');
const TextCleaner = require('../utils/textCleaner');

class AssistantService {
    constructor() {
        this.client = client;
        this.assistant = null;
    }

    /**
     * 어시스턴트 초기화
     * @param {string} assistantId - 어시스턴트 ID (포털에서 생성한 어시스턴트의 ID값을 넣음)
     */
    async initAssistant(assistantId) {
        try {
            this.assistant = await this.client.beta.assistants.retrieve(assistantId);
            logger.info(`어시스턴트 초기화 완료: ${this.assistant.name}`);
        } catch (error) {
            logger.error('어시스턴트 초기화 실패', error);
        }
    }

    /**
     * Run 상태가 완료될 때까지 대기하는 함수
     * @param {string} threadId - 스레드 ID
     * @param {string} runId - Run ID
     * @param {AbortSignal} abortSignal - 요청 중단 신호
     */
    async checkRunStatus(threadId, runId, abortSignal) {
        let run = await this.client.beta.threads.runs.retrieve(runId, { thread_id: threadId });

        while (run.status !== "completed" && run.status !== "incomplete") {
            // 사용자가 중지하기 요청 시
            if (abortSignal?.aborted) {
                try {
                    await this.client.beta.threads.runs.cancel(runId, { thread_id: threadId });
                    logger.info(`Run 취소 요청 완료 - runId: ${runId}`);
                } catch (cancelError) {
                    logger.warn(`Run 취소 실패 - runId: ${runId}, status: ${run.status}`, cancelError.message);
                }
                throw new Error('요청이 중단되었습니다.');
            }

            await new Promise(resolve => setTimeout(resolve, 500));
            run = await this.client.beta.threads.runs.retrieve(runId, { thread_id: threadId });
            logger.debug(`Run 상태 확인: ${run.status}`);
            if (run.status === "failed" || run.status === "expired" || run.status === "cancelled") {
                throw new Error(`Run이 실패했습니다. 상태: ${run.status}`);
            }
            if (run.status === "requires_action") {
                throw new Error('Run에서 사용자 액션이 필요합니다. Function call 등의 처리가 구현되지 않았습니다.');
            }
        }

        // incomplete 상태에서도 부분 응답을 처리하기 위해 run 반환
        if (run.status === "incomplete") {
            logger.warn(`Run이 불완전하게 완료되었습니다. 사유: ${run.incomplete_details?.reason}`, {
                threadId,
                runId,
                usage: run.usage
            });
        }

        return run;
    }

    async fileSearch(threadId, runId) {
        const runSteps = await this.client.beta.threads.runs.steps.list(runId, { thread_id: threadId });
        const includedFileStep = runSteps.data.find(step => step.step_details.type === 'tool_calls' && step.step_details.tool_calls?.length > 0);
        if (!includedFileStep) {
            logger.info('파일 검색 단계가 없습니다.');
            return;
        }
        const toolCallsResults = includedFileStep.step_details.tool_calls[0].file_search.results;
        if (!toolCallsResults) {
            logger.info('파일 검색 결과가 없습니다.');
            return;
        }
        const topScore = toolCallsResults.reduce((max, current) => {
            return current.score > max.score ? current : max
        });
        logger.info('검색된 파일:', `${topScore.file_name} (${topScore.file_id})`);
        return {
            fileId: topScore.file_id,
            fileName: topScore.file_name,
            score: topScore.score
        }
    }

    /**
     * 새로운 스레드 생성
     * @returns {Promise<Object>} thread 객체
     */
    async createThread() {
        try {
            const thread = await this.client.beta.threads.create();
            logger.info(`새 스레드 생성 완료: ${thread.id}`);
            return thread;
        } catch (error) {
            logger.error('스레드 생성 중 오류', error);
            throw error;
        }
    }

    /**
     * 기존 스레드 조회
     * @param {string} threadId - 스레드 ID
     * @returns {Promise<Object>} thread 객체
     */
    async getThread(threadId) {
        try {
            const thread = await this.client.beta.threads.retrieve(threadId);
            logger.debug(`스레드 정보 조회 완료: ${threadId}`);
            return thread;
        } catch (error) {
            logger.error(`스레드 조회 중 오류 - threadId: ${threadId}`, error);
            throw error;
        }
    }

    /**
     * Assistant API 호출
     * @param {Object} requestData - 요청 데이터
     * @param {string} threadId - 사용할 스레드 ID
     * @param {AbortSignal} abortSignal - 요청 중단 신호
     * @returns {Promise<Object>} Assistant 응답과 어시스턴트 메시지를 포함한 객체
     */
    async createCompletion(requestData, threadId, abortSignal) {
        try {
            const { roomSrno, text } = requestData;
            logger.debug(`Assistant 완성 요청 시작 - roomSrno: ${roomSrno}, threadId: ${threadId}`, {
                textLength: text?.length
            });
            
            if (!threadId) {
                throw new Error('threadId는 필수 항목입니다.');
            }
            if (!text) {
                throw new Error('text는 필수 항목입니다.');
            }

            // 스레드에 사용자가 입력한 메세지 생성
            await this.client.beta.threads.messages.create(threadId, {
                role: "user",
                content: text
            });
            
            // 스레드 실행
            const run = await this.client.beta.threads.runs.create(threadId, {assistant_id: this.assistant.id}, { signal: abortSignal });

            // 응답 대기
            const completedRun = await this.checkRunStatus(threadId, run.id, abortSignal);

            const file = await this.fileSearch(threadId, run.id);
            const messages = await this.client.beta.threads.messages.list(threadId);
            const rawContents = messages.body.data[0].content[0].text.value; // GPT가 제공한 원본 응답

            // 어노테이션 제거
            const cleanedContents = TextCleaner.removeAnnotations(rawContents);

            // Assistant 응답 메시지 생성
            const assistantMessage = {
                role: 'assistant',
                content: cleanedContents
            };

            // incomplete 상태 확인
            const isIncomplete = completedRun.status === 'incomplete';
            const incompleteReason = isIncomplete ? completedRun.incomplete_details?.reason : null;

            // 응답 데이터 구성
            const responseData = {
                choices: [{
                    message: assistantMessage,
                    finish_reason: isIncomplete ? 'length' : 'stop'
                }],
                usage: {
                    prompt_tokens: completedRun.usage?.prompt_tokens || 0,
                    completion_tokens: completedRun.usage?.completion_tokens || 0,
                    total_tokens: completedRun.usage?.total_tokens || 0
                }
            };

            const assistantResponse = new AssistantResponseDto(responseData);

            logger.info(`Assistant 완성 ${isIncomplete ? '(불완전)' : '성공'} - roomSrno: ${roomSrno}`, {
                responseLength: cleanedContents?.length,
                originalLength: rawContents?.length,
                threadId,
                incomplete: isIncomplete,
                incompleteReason: incompleteReason
            });

            // 응답 반환
            return {
                response: assistantResponse,
                threadId: threadId,
                runId: run.id,
                file: file,
                incomplete: isIncomplete,
                incompleteReason: incompleteReason
            };
        } catch (error) {
            if (error.name === 'AbortError') {
                logger.info(`Assistant 요청 중단됨 - roomSrno: ${requestData.roomSrno}`);
                return {
                    response: {
                        choices: [{
                            message: { role: 'assistant', content: '요청이 중단되었습니다.' },
                            finish_reason: 'stop'
                        }]
                    }
                };
            }
            
            logger.error(`Assistant 완성 중 오류 발생 - roomSrno: ${requestData.roomSrno}`, error);
            throw error;
        }
    }
}

module.exports = AssistantService; 