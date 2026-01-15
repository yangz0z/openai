/**
 * 텍스트에서 Assistant API 어노테이션을 제거하는 유틸리티
 */
class TextCleaner {
    /**
     * Assistant API 응답에서 출처 어노테이션을 제거
     *
     * 제거되는 패턴:
     * - 【숫자†source】 (예: 【4.1†source】, 【29†source】)
     * - [숫자:숫자†source] (예: [3:0†source])
     * - 【숫자†파일명】 (예: 【1†document.pdf】)
     *
     * @param {string} text - 정리할 텍스트
     * @returns {string} 어노테이션이 제거된 텍스트
     */
    static removeAnnotations(text) {
        if (!text || typeof text !== 'string') {
            return text;
        }

        // 【숫자†source】 패턴 제거 (일반적인 어노테이션)
        // 【4.1†source】, 【29†source】 등
        text = text.replace(/【[0-9.]+†[^】]*】/g, '');

        // 【숫자:숫자†source】 패턴 제거 (콜론 포함 어노테이션)
        // 【34:0†source】 등
        text = text.replace(/【[0-9]+:[0-9]+†[^】]*】/g, '');

        // [숫자:숫자†source] 패턴 제거 (file_search 어노테이션)
        // [3:0†source] 등
        text = text.replace(/\[[0-9]+:[0-9]+†[^\]]*\]/g, '');

        // 【숫자†파일명】 패턴 제거 (파일 인용)
        // 【1†document.pdf】 등 (이미 위에서 처리되지만 명시적으로 추가)

        // 앞뒤 공백 제거
        text = text.trim();

        return text;
    }

    /**
     * 텍스트에 어노테이션이 포함되어 있는지 확인합니다.
     *
     * @param {string} text - 확인할 텍스트
     * @returns {boolean} 어노테이션 포함 여부
     */
    static hasAnnotations(text) {
        if (!text || typeof text !== 'string') {
            return false;
        }

        // 【숫자†...】 패턴 확인
        const japaneseBasicPattern = /【[0-9.]+†[^】]*】/;

        // 【숫자:숫자†...】 패턴 확인
        const japaneseColonPattern = /【[0-9]+:[0-9]+†[^】]*】/;

        // [숫자:숫자†...] 패턴 확인
        const squarePattern = /\[[0-9]+:[0-9]+†[^\]]*\]/;

        return japaneseBasicPattern.test(text) || japaneseColonPattern.test(text) || squarePattern.test(text);
    }

    /**
     * 텍스트에서 발견된 어노테이션 목록을 반환
     *
     * @param {string} text - 분석할 텍스트
     * @returns {Array<string>} 발견된 어노테이션 배열
     */
    static findAnnotations(text) {
        if (!text || typeof text !== 'string') {
            return [];
        }

        const annotations = [];

        // 【숫자†...】 패턴 찾기
        const japaneseBasicMatches = text.match(/【[0-9.]+†[^】]*】/g);
        if (japaneseBasicMatches) {
            annotations.push(...japaneseBasicMatches);
        }

        // 【숫자:숫자†...】 패턴 찾기
        const japaneseColonMatches = text.match(/【[0-9]+:[0-9]+†[^】]*】/g);
        if (japaneseColonMatches) {
            annotations.push(...japaneseColonMatches);
        }

        // [숫자:숫자†...] 패턴 찾기
        const squareMatches = text.match(/\[[0-9]+:[0-9]+†[^\]]*\]/g);
        if (squareMatches) {
            annotations.push(...squareMatches);
        }

        return annotations;
    }
}

module.exports = TextCleaner;