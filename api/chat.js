// POST /api/chat { q } — 소상공인 인허가 안내 챗봇(RAG).
// 질문의 개인정보를 가린 뒤 근거 조각(regulations.json)을 찾아 AI 에게 S1..Sn 번호로 주고,
// AI 가 그 번호만 인용해 답하게 한다. 목록에 없는 번호는 서버가 버린다. AI 가 실패하면 조문 원문을 그대로 보여 준다.
import { allow, handler, rateLimited, readJson, send } from './_lib/http.js';
import { callAI } from './_lib/ai.js';
import { cite, search } from './_lib/kb.js';
import { maskPII } from './_lib/mask.js';

const SYSTEM = `너는 화성특례시 소상공인 옥외광고물 인허가 안내 도우미다.
반드시 아래 [근거] 조각 안의 내용으로만 답한다. 근거에 없는 수치·조문·전화번호는 만들지 않는다.
답은 쉬운 말로 3~5문장, 존댓말. 근거로 답할 수 없으면 "제공된 근거 문서에서는 확인되지 않습니다"라고 말하고 화성특례시 옥외광고 담당 부서 확인을 권한다.
JSON 하나로만 답한다: {"answer":"...", "cites":["S1","S2"]}`;

export default handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  if (rateLimited(req, res, 20)) return;
  const { q } = await readJson(req);
  const question = maskPII(String(q || '').trim()).slice(0, 300);
  if (!question) return send(res, 400, { error: '질문을 입력해 주세요' });

  const hits = search(question, 4);
  if (!hits.length) {
    return send(res, 200, {
      answer: '제공된 근거 문서에서는 관련 내용을 찾지 못했습니다. 광고물 종류(현수막·입간판·벽면 간판 등)를 넣어 다시 물어보시거나, 화성특례시 옥외광고 담당 부서에 확인해 주세요.',
      cites: [],
      engine: { mode: '검색 결과 없음' },
    });
  }
  const labeled = hits.map((it, i) => ({ label: `S${i + 1}`, it }));
  const context = labeled.map(({ label, it }) => `[${label}] ${it.law} ${it.article}: ${it.text}`).join('\n');

  const ai = await callAI({
    system: SYSTEM,
    user: `[근거]\n${context}\n\n[질문]\n${question}`,
    validate: (j) => {
      if (typeof j.answer !== 'string' || !j.answer.trim()) throw new Error('answer 없음');
      return j;
    },
  });

  if (ai.ok) {
    const valid = new Map(labeled.map(({ label, it }) => [label, it]));
    const cites = [...new Set((ai.json.cites || []).map(String))].filter((c) => valid.has(c)).map((c) => cite(valid.get(c)));
    return send(res, 200, {
      answer: ai.json.answer.trim(),
      cites: cites.length ? cites : [cite(hits[0])],
      engine: { mode: 'AI', provider: ai.provider, model: ai.model, tried: ai.tried },
    });
  }
  const top = hits[0];
  send(res, 200, {
    answer: `AI 연결이 없어 가장 관련 있는 조문을 그대로 보여 드립니다. ${top.text}`,
    cites: hits.slice(0, 2).map(cite),
    engine: { mode: '시연', tried: ai.tried },
  });
});
