// 개인정보 가림 — 외부 AI 로 보내기 전과 감사 로그에 남기기 전에 쓴다.

const PATTERNS = [
  [/\b(\d{6})[-\s]?([1-4])\d{6}\b/g, '$1-$2******'], // 주민등록번호
  [/\b(01[016789])[-\s.]?(\d{3,4})[-\s.]?(\d{4})\b/g, (_, a, _b, c) => `${a}-****-${c}`], // 휴대전화
  [/\b(0\d{1,2})[-\s.]?(\d{3,4})[-\s.]?(\d{4})\b/g, (_, a, _b, c) => `${a}-****-${c}`], // 일반전화
  [/([\w.+-]{1,64})@([\w-]+\.[\w.-]+)/g, (_, u, d) => `${u.slice(0, 2)}***@${d}`], // 이메일
];

export function maskPII(text) {
  let s = String(text ?? '');
  for (const [re, rep] of PATTERNS) s = s.replace(re, rep);
  return s;
}

export function maskPhone(phone) {
  return maskPII(phone);
}
