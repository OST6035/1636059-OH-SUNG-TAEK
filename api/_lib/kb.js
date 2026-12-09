// 근거 법령 조각 검색 — 외부 벡터DB 없이 한국어 2글자 단위(bigram) 겹침 + 태그 가산점으로 고른다.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = JSON.parse(readFileSync(path.join(here, '..', '_data', 'regulations.json'), 'utf8'));
export const ITEMS = DATA.items;
const BY_ID = new Map(ITEMS.map((it) => [it.id, it]));
const TAG_DF = new Map();
for (const it of ITEMS) for (const t of it.tags) TAG_DF.set(t, (TAG_DF.get(t) || 0) + 1);

export function getItem(id) {
  return BY_ID.get(id) || null;
}

function grams(s) {
  const t = String(s).replace(/[^\p{L}\p{N}]/gu, '');
  const out = new Set();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}

export function search(query, k = 4) {
  const q = String(query || '');
  const qg = grams(q);
  // 태그가 여러 조각에 흔하면 덜 중요하게(IDF 비슷한 가중), 본문 겹침은 길이로 나눠 긴 조각이 유리하지 않게 한다
  const scored = ITEMS.map((it) => {
    const bg = grams(`${it.article} ${it.text}`);
    let overlap = 0;
    for (const g of qg) if (bg.has(g)) overlap += 1;
    let tagScore = 0;
    for (const tag of it.tags) if (q.includes(tag)) tagScore += 6 / TAG_DF.get(tag);
    const score = tagScore + (overlap * 4) / Math.sqrt(bg.size);
    return { it, score };
  });
  return scored
    .filter((x) => x.score > 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.it);
}

export function cite(it) {
  return { id: it.id, law: it.law, article: it.article, text: it.text, source: it.source };
}
