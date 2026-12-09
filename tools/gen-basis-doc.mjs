// api/_data/regulations.json → docs/근거자료/옥외광고물_법령근거.md (사람이 읽는 판)
// 실행: node tools/gen-basis-doc.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const d = JSON.parse(readFileSync('api/_data/regulations.json', 'utf8'));
const lines = [
  '# 옥외광고물 법령 근거 (챗봇·AI 분석이 인용하는 조문)',
  '',
  '> 이 문서는 `api/_data/regulations.json` 에서 자동으로 만든다. 챗봇과 AI 분석은 **이 목록 안의 조문만** 근거로 인용하고, 목록에 없는 번호를 AI 가 내놓으면 서버가 버린다.',
  `> ${d._설명}`,
  '',
  '| 번호 | 법령 | 조문 |',
  '|---|---|---|',
  ...d.items.map((it) => `| ${it.id} | ${it.law} | ${it.article} |`),
  '',
];
for (const it of d.items) {
  lines.push(`## ${it.id} — ${it.article}`, '', `**${it.law}**`, '', it.text, '', `- 검색 태그: ${it.tags.join(', ')}`, `- 출처: <${it.source}>`, '');
}
lines.push('## 확인이 더 필요한 부분', '',
  '- 과태료 **금액**(기본 금액·상습 가산 50%)은 시연용 산정표다. 실제 금액은 시행령 별표의 과태료 부과기준과 화성시 기준을 확인해 `api/_lib/rules.js` 를 고쳐야 한다. 법정 상한(500만원 이하)만 법률 조문이다.',
  '- 입간판 세부 기준(1m 이내 등)은 경기도 조례·수원시 고시 기반 안내다. 화성시 특정구역 고시는 따로 확인해야 한다.',
  '- 화성시 정당·집회 현수막 조례 개정(2026.2.)은 보도 기준이며, 의결·공포 여부는 국가법령정보센터 자치법규에서 확인한다.', '');
mkdirSync('docs/근거자료', { recursive: true });
writeFileSync('docs/근거자료/옥외광고물_법령근거.md', lines.join('\n'));
console.log('작성:', d.items.length, '개 조문');
