// GET /api/status — 화면 상단 「엔진 상태」 표시용. 키 값은 절대 돌려주지 않고, 있는지만 알린다.
import { allow, env, handler, send } from './_lib/http.js';
import { configured } from './_lib/ai.js';

export default handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const ai = configured();
  send(res, 200, {
    server: true,
    ai,
    aiReady: ai.some((p) => p.ready),
    lawApi: !!env('LAW_OC'),
    platform: process.env.VERCEL ? 'Vercel' : '로컬',
  });
});
