// 위반 유형 → 적용 근거 · 과태료 초안 산정.
// 법령 근거와 금액은 AI 가 정하지 않고 이 규칙표가 정한다(설명 가능성·일관성). AI 는 사진·문구에서 사실만 뽑는다.
//
// ⚠ 금액은 [시연 산정표]다. 법정 상한(법 제20조제1항: 500만원 이하)만 실제 법령이고,
//   기본 금액·가산 비율은 실제 부과기준(시행령 별표 과태료 부과기준, 화성시 기준)을 확인해 바꿔야 한다.

export const FINE_CAP = 5_000_000; // 법 제20조제1항 상한

export const TYPES = {
  현수막: { base: 300_000, laws: ['LAW-3', 'GG-12', 'HS-3', 'LAW-20', 'LAW-10-2'], summary: '지정게시대 외 무단 게시(신고 검인 없음)' },
  에어라이트: { base: 400_000, laws: ['LAW-3', 'ENF-3', 'GG-STAND', 'LAW-20', 'LAW-10-2'], summary: '풍선형 입간판의 보행로 무단 점용' },
  입간판: { base: 250_000, laws: ['LAW-3', 'ENF-3', 'GG-STAND', 'LAW-20', 'LAW-10-2'], summary: '보행 통행을 방해하는 입간판' },
};

export const ALIASES = [
  [/현수막|배너|플래카드|펼침막|banner/i, '현수막'],
  [/에어라이트|풍선|에어간판|air/i, '에어라이트'],
  [/입간판|A형|a형|배너간판|스탠드|간판/i, '입간판'],
];

export function normalizeType(t) {
  const s = String(t || '');
  if (TYPES[s]) return s;
  for (const [re, name] of ALIASES) if (re.test(s)) return name;
  return '현수막';
}

// 정당·선거·공공기관 현수막은 적용배제(법 제8조) 가능성 → 과태료 산정 대신 담당자 검토로 돌린다
const EXEMPT = /정당|의정보고|당원|도의원|시의원|구의원|국회의원|후보|선거|당협|시청|구청|군청|행정복지센터|주민센터|공공기관|캠페인|공익|국민의힘|민주당|조국혁신당|개혁신당|진보당/;

export function assess({ adType, text = '', repeatCount = 0, detectedAt = '' }) {
  const type = normalizeType(adType);
  const rule = TYPES[type];
  const exempt = EXEMPT.test(text);
  if (exempt) {
    return {
      adType: type, exempt: true, fineAmount: 0, laws: ['LAW-2-2', 'HS-2026'],
      summary: '정당·공공 목적 현수막으로 보임 — 적용배제(법 제8조) 여부를 담당자가 먼저 확인',
      steps: ['문구에서 정당·공공기관 표현 감지 → 과태료 산정 보류'],
    };
  }
  const steps = [`기본 금액(${type}) ${rule.base.toLocaleString()}원`];
  let amount = rule.base;
  if (repeatCount >= 3) {
    amount = Math.round(amount * 1.5);
    steps.push(`같은 연락처 누적 적발 ${repeatCount}회(3회 이상) → 50% 가산`);
  }
  const d = new Date(String(detectedAt).replace(' ', 'T'));
  if (!Number.isNaN(d.getTime())) {
    const h = d.getHours();
    const wd = d.getDay();
    if (h >= 21 || h < 6 || wd === 0 || wd === 6) steps.push('야간·주말 게시 → 오토콜 우선 대상으로 표시(금액 가산 없음)');
  }
  amount = Math.min(Math.round(amount / 10_000) * 10_000, FINE_CAP);
  steps.push(`법정 상한 ${FINE_CAP.toLocaleString()}원 이내 확인`);
  return { adType: type, exempt: false, fineAmount: amount, laws: rule.laws, summary: rule.summary, steps };
}

// 오토콜 발신 주기 — 누적 적발 횟수로 위험 단계를 나눈다[팀 설계안]
export function callPlan(violationCount) {
  const n = Number(violationCount) || 0;
  if (n >= 10) return { tier: '고위험 상습', interval: '15분 간격 집중 경고', minutes: 15 };
  if (n >= 5) return { tier: '중위험 반복', interval: '30분 간격 자동 경고', minutes: 30 };
  return { tier: '초기 위반', interval: '1시간 간격 계도 안내', minutes: 60 };
}

// 게시 시각 목록에서 가장 많이 걸린 요일·시간대를 찾는다
export function peakPattern(times = []) {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const dayCnt = new Map();
  const slotCnt = new Map();
  for (const t of times) {
    const d = new Date(String(t).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) continue;
    dayCnt.set(d.getDay(), (dayCnt.get(d.getDay()) || 0) + 1);
    const slot = Math.floor(d.getHours() / 3) * 3;
    slotCnt.set(slot, (slotCnt.get(slot) || 0) + 1);
  }
  if (!slotCnt.size) return null;
  const topDays = [...dayCnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([d]) => days[d]);
  const [slot] = [...slotCnt.entries()].sort((a, b) => b[1] - a[1])[0];
  const pad = (n) => String(n % 24).padStart(2, '0');
  return `${topDays.join('·')} ${pad(slot)}:00~${pad(slot + 3)}:00`;
}
