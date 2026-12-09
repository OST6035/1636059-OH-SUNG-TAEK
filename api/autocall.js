// POST /api/autocall { advertiser, phone, violationCount, times:[...] } — 상습 광고주 경고 발신 계획과 안내 문구 생성.
// 실제 전화는 걸지 않는다(시연). 발신 주기는 규칙표가, 안내 문구는 AI 가 만든다. AI 실패 시 정해진 문구를 쓴다.
import { allow, handler, rateLimited, readJson, send } from './_lib/http.js';
import { callAI } from './_lib/ai.js';
import { callPlan, peakPattern } from './_lib/rules.js';
import { maskPhone } from './_lib/mask.js';

const SYSTEM = `너는 화성특례시 도시경관과 자동 경고 음성 안내문 작성 보조다.
불법 옥외광고물을 반복 게시한 광고주에게 들려줄 정중하지만 단호한 음성 안내문을 3문장 이내로 쓴다.
포함: 화성특례시 도시경관과임을 밝힘, 허가·신고 없는 현수막·입간판은 과태료 대상(옥외광고물법 제20조, 500만원 이하)임, 자진 철거 요청.
금지: 욕설·위협·확인되지 않은 금액·개인 이름 언급. JSON 하나로만: {"script":"..."}`;

export default handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  if (rateLimited(req, res, 20)) return;
  const b = await readJson(req);
  const plan = callPlan(b.violationCount);
  const peak = peakPattern(Array.isArray(b.times) ? b.times : []);
  const ai = await callAI({
    system: SYSTEM,
    user: `광고주 유형: ${String(b.advertiser || '').replace(/\[.*?\]/g, '').slice(0, 30)} / 누적 적발 ${Number(b.violationCount) || 0}회 / 위험 단계 ${plan.tier}`,
    validate: (j) => {
      if (typeof j.script !== 'string' || j.script.length < 10) throw new Error('script 없음');
      j.script = j.script.slice(0, 300);
      return j;
    },
  });
  const script = ai.ok
    ? ai.json.script
    : '안녕하십니까, 화성특례시 도시경관과입니다. 귀하의 번호가 표시된 광고물이 허가·신고 없이 게시된 것으로 확인되었습니다. 옥외광고물법 제20조에 따라 500만원 이하의 과태료 대상이 될 수 있으니 즉시 자진 철거해 주시기 바랍니다.';
  send(res, 200, {
    target: maskPhone(b.phone || ''),
    plan,
    peak,
    script,
    simulated: true,
    engine: ai.ok ? { mode: 'AI', provider: ai.provider, model: ai.model } : { mode: '시연', tried: ai.tried },
  });
});
