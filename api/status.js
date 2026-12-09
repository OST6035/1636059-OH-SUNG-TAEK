// GET /api/status — 화면 상단 「엔진 상태」 표시용. 키 값은 절대 돌려주지 않고, 있는지만 알린다.
import { allow, env, handler, rateLimited, send } from './_lib/http.js';
import { callAI, configured, geminiPlan } from './_lib/ai.js';

export default handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const ai = configured();
  // /api/status?test=1 → 실제로 AI 를 한 번 불러 보고 공급자별 성공·실패 이유를 돌려준다(키 값은 내보내지 않음)
  if (/[?&]test=1/.test(req.url || '')) {
    if (rateLimited(req, res, 5)) return;
    const r = await callAI({ system: 'JSON 하나로만 답한다.', user: '{"ok": true} 를 그대로 돌려줘.' });
    return send(res, 200, { ok: r.ok, provider: r.provider || null, model: r.model || null, tried: r.tried, geminiCandidates: await geminiPlan() });
  }
  send(res, 200, {
    server: true,
    ai,
    aiReady: ai.some((p) => p.ready),
    lawApi: !!env('LAW_OC'),
    platform: process.env.VERCEL ? 'Vercel' : '로컬',
  });
});
