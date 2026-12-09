// 화면 상태 저장 — 새로고침해도 결재·반려·신고 내역이 남도록 브라우저(localStorage)에 저장한다.
// 서버 DB 가 아니라 「보는 사람 브라우저 한 곳」에만 남는다. 저장이 막힌 환경에서는 메모리로만 동작한다.

const STORE_KEY = 'hs-adguard-v2';
const clone = (v) => JSON.parse(JSON.stringify(v));

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (Array.isArray(s.cases) && Array.isArray(s.autoCalls) && Array.isArray(s.auditLogs)) return s;
    }
  } catch (e) {
    /* 저장소 사용 불가 → 초기값 */
  }
  return { cases: clone(SEED_CASES), autoCalls: clone(SEED_AUTOCALLS), auditLogs: clone(SEED_AUDIT) };
}

const state = loadState();
const cases = state.cases;
const autoCalls = state.autoCalls;
const auditLogs = state.auditLogs;
const chatHistory = clone(SEED_CHAT);

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ cases, autoCalls, auditLogs }));
  } catch (e) {
    /* 저장 실패는 무시(시연에는 지장 없음) */
  }
}

function resetDemo() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch (e) {
    /* 무시 */
  }
  location.reload();
}
