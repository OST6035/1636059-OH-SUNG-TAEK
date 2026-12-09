// GET /api/law — 국가법령정보 공동활용 API(LAW_OC)로 옥외광고물법·시행령·화성시 조례의 현행 시행일을 조회한다.
// 키가 없거나 실패하면 이유와 함께 regulations.json 목록을 「시연 값」으로 돌려준다.
import { allow, env, handler, send } from './_lib/http.js';
import { ITEMS } from './_lib/kb.js';

const DRF = 'https://www.law.go.kr/DRF/lawSearch.do';
const TARGETS = [
  { target: 'law', query: '옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 법률' },
  { target: 'ordin', query: '화성시 옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 조례' },
];

function deepFind(obj, key) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (key in obj) return obj[key];
  for (const v of Object.values(obj)) {
    const r = deepFind(v, key);
    if (r !== undefined) return r;
  }
  return undefined;
}
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const fmt = (d) => (/^\d{8}$/.test(String(d)) ? `${String(d).slice(0, 4)}.${String(d).slice(4, 6)}.${String(d).slice(6)}.` : d || '');

async function lookup(oc, { target, query }) {
  const url = `${DRF}?OC=${encodeURIComponent(oc)}&target=${target}&type=JSON&display=20&query=${encodeURIComponent(query)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (/사용자\s*정보\s*검증|미신청|인증.*실패|등록되지\s*않은/.test(text)) throw new Error('OC 승인 안 됨(활용 신청·도메인 등록 확인)');
  const list = arr(deepFind(JSON.parse(text), 'law'));
  return list.slice(0, 5).map((x) => ({
    name: x['법령명한글'] || x['자치법규명'] || '',
    effective: fmt(x['시행일자']),
    promulgated: fmt(x['공포일자']),
    kind: x['법령구분명'] || x['자치법규종류'] || '',
    link: x['법령상세링크'] || x['자치법규상세링크'] ? `https://www.law.go.kr${x['법령상세링크'] || x['자치법규상세링크']}` : '',
  }));
}

export default handler(async (req, res) => {
  if (!allow(req, res, ['GET'])) return;
  const oc = env('LAW_OC');
  const local = [...new Map(ITEMS.map((it) => [it.law, { name: it.law, source: it.source }])).values()];
  if (!oc) return send(res, 200, { live: false, reason: 'LAW_OC 키 비어 있음', laws: local });
  try {
    const results = (await Promise.all(TARGETS.map((t) => lookup(oc, t)))).flat();
    send(res, 200, { live: true, laws: results });
  } catch (e) {
    send(res, 200, { live: false, reason: e.message, laws: local });
  }
});
