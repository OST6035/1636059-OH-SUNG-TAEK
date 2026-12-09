// POST /api/analyze — 현장 채증 사진(또는 시연 샘플 설명)을 AI 로 읽어 과태료 사전통지서 초안을 만든다.
// 요청: { image?: "data:image/jpeg;base64,...", sample?: {district,address,adType,extractedText,advertiser,phone,detectedAt}, repeatCount?: number }
// 흐름: (1) AI 는 사진·문구에서 "사실"만 뽑는다(유형·문구·연락처·설치 위치) → (2) 법령 근거·금액은 서버 규칙표(rules.js)가 정한다
//       → (3) 최종 처분은 화면에서 담당 공무원이 결재한다. AI 가 모두 실패하면 샘플 값으로 「시연 모드」 응답.
import { allow, handler, rateLimited, readJson, send } from './_lib/http.js';
import { callAI, splitDataUrl } from './_lib/ai.js';
import { assess, normalizeType } from './_lib/rules.js';
import { cite, getItem } from './_lib/kb.js';
import { maskPII } from './_lib/mask.js';

const SYSTEM = `너는 화성특례시 도시경관과의 불법 옥외광고물 채증 보조 AI다.
사진(또는 현장 설명)에서 보이는 사실만 뽑아 JSON 하나로만 답한다. 법 조문이나 과태료 금액은 쓰지 않는다(서버가 정한다).
형식:
{"isAd": true|false,
 "adType": "현수막"|"에어라이트"|"입간판"|"해당없음",
 "text": "광고물에 적힌 주요 문구(최대 60자, 안 보이면 빈 문자열)",
 "advertiser": "상호나 광고주(보이지 않으면 '미확인')",
 "phone": "적힌 전화번호(없으면 빈 문자열)",
 "placement": "가로수·전봇대·신호등"|"보행로·차도"|"지정게시대"|"건물 벽면"|"기타",
 "hasPermitStamp": true|false,
 "confidence": 0~100 사이 정수,
 "reasons": ["판단 근거 1~3개, 각 30자 이내"]}
규칙: 추측으로 연락처를 만들지 않는다. 정당·선거·공공기관 현수막이면 문구를 그대로 적는다. 광고물이 아니면 isAd=false.`;

function validate(j) {
  const allowed = ['현수막', '에어라이트', '입간판', '해당없음'];
  if (!allowed.includes(j.adType)) j.adType = normalizeType(j.adType);
  j.confidence = Math.max(0, Math.min(100, Math.round(Number(j.confidence) || 0)));
  j.reasons = Array.isArray(j.reasons) ? j.reasons.slice(0, 3).map(String) : [];
  j.text = String(j.text || '').slice(0, 80);
  j.advertiser = String(j.advertiser || '미확인').slice(0, 40);
  j.phone = String(j.phone || '').slice(0, 20);
  j.placement = String(j.placement || '기타');
  j.isAd = j.isAd !== false && j.adType !== '해당없음';
  j.hasPermitStamp = !!j.hasPermitStamp;
  return j;
}

export default handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  if (rateLimited(req, res, 12)) return;
  const body = await readJson(req);
  const image = body.image ? splitDataUrl(body.image) : null;
  if (body.image && !image) return send(res, 400, { error: 'png·jpeg·webp 사진만 받습니다' });
  const sample = body.sample || {};
  const repeatCount = Math.max(0, Number(body.repeatCount) || 0);

  const user = image
    ? `화성시 ${sample.district || ''} 현장에서 찍은 채증 사진이다. 형식대로 답하라.`
    : `현장 설명(시연 샘플): 권역=${sample.district || ''}, 위치=${sample.address || ''}, 단속반 메모=${sample.adType || ''} / 문구 "${maskPII(sample.extractedText || '')}" / 광고주 ${sample.advertiser || '미확인'}. 형식대로 답하라.`;

  const ai = await callAI({ system: SYSTEM, user, image, validate });

  let facts;
  let engine;
  if (ai.ok) {
    facts = ai.json;
    // 사진에 번호가 없거나 텍스트 분석이면 샘플 값을 보충(시연 샘플은 비식별 번호)
    if (!image) {
      facts.phone = facts.phone && !facts.phone.includes('*') ? facts.phone : sample.phone || '';
      if (!facts.text) facts.text = sample.extractedText || '';
    }
    engine = { mode: 'AI', provider: ai.provider, model: ai.model, input: image ? '사진(비전)' : '현장 설명(텍스트)', tried: ai.tried };
  } else {
    facts = validate({
      isAd: true,
      adType: sample.adType || '현수막',
      text: sample.extractedText || '',
      advertiser: sample.advertiser || '미확인',
      phone: sample.phone || '',
      placement: '보행로·차도',
      hasPermitStamp: false,
      confidence: Number(sample.confidence) || 90,
      reasons: ['AI 연결 없음 — 시연 샘플 값 사용'],
    });
    engine = { mode: '시연', provider: null, model: null, input: image ? '사진(읽지 못함)' : '시연 샘플', tried: ai.tried };
  }

  const decision = facts.isAd
    ? assess({ adType: facts.adType, text: `${facts.text} ${facts.advertiser}`, repeatCount, detectedAt: sample.detectedAt })
    : { adType: '해당없음', exempt: true, fineAmount: 0, laws: [], summary: '광고물이 아닌 것으로 보임 — 반려 권장', steps: [] };

  const flags = [];
  if (facts.hasPermitStamp) flags.push('신고 검인이 보임 → 적법 게시물일 수 있음(반려 검토)');
  if (facts.placement === '지정게시대') flags.push('지정게시대 게시물 → 오탐지 가능성 높음');
  if (decision.exempt && facts.isAd) flags.push('정당·공공 현수막 가능성 → 적용배제 확인');
  if (facts.confidence < 80) flags.push('신뢰도 80% 미만 → 현장 재확인 권장');

  const laws = decision.laws.map(getItem).filter(Boolean).map(cite);
  const short = (l) =>
    `${l.law
      .replace('옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 법률 시행령', '옥외광고물법 시행령')
      .replace('옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 법률', '옥외광고물법')
      .replace(/ 옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 조례.*$/, ' 옥외광고물 조례')} ${l.article.split('(')[0].trim()}`;
  const ruleText = laws.length ? `${laws.slice(0, 2).map(short).join(' 및 ')} — ${decision.summary}` : decision.summary;

  send(res, 200, {
    result: {
      adType: decision.adType,
      extractedText: facts.text,
      advertiser: facts.advertiser,
      phone: facts.phone,
      placement: facts.placement,
      confidence: facts.confidence,
      reasons: facts.reasons,
      fineAmount: decision.fineAmount,
      fineSteps: decision.steps,
      violationRule: ruleText,
      exempt: decision.exempt,
      flags,
    },
    basis: laws,
    engine,
    notice: '법령 근거·금액은 서버 규칙표가 정한 초안이며, 최종 처분은 담당 공무원이 결재합니다. 금액 기준은 시연용 산정표입니다.',
  });
});
