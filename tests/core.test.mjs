// 핵심 규칙 시험: 개인정보 가림 · 근거 검색 · 과태료 규칙표 · 동선 최적화
import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPII } from '../api/_lib/mask.js';
import { search, ITEMS } from '../api/_lib/kb.js';
import { assess, callPlan, peakPattern, FINE_CAP, normalizeType } from '../api/_lib/rules.js';
import { optimizeRoute } from '../api/_lib/route.js';

test('개인정보 가림: 휴대전화·주민번호·이메일', () => {
  const s = maskPII('연락처 010-1234-5678, 900101-1234567, abcd@test.com');
  assert.ok(!s.includes('1234-5678'));
  assert.ok(s.includes('010-****-5678'));
  assert.ok(s.includes('900101-1******'));
  assert.ok(s.includes('ab***@test.com'));
});

test('근거 검색: 질문 유형별로 맞는 조문이 1순위', () => {
  assert.equal(search('현수막 지정게시대 신청 절차')[0].id, 'GG-12');
  assert.equal(search('가게 앞 입간판 설치해도 되나요')[0].id, 'GG-STAND');
  assert.equal(search('불법 현수막 과태료 얼마')[0].id, 'LAW-20');
  assert.equal(search('벽면 간판 허가 기준')[0].id, 'ENF-4');
  assert.deepEqual(search('오늘 날씨 어때'), []);
});

test('근거 데이터: 모든 조각에 출처가 있다', () => {
  for (const it of ITEMS) {
    assert.match(it.source, /^https:\/\//, it.id);
    assert.ok(it.text.length > 20, it.id);
  }
});

test('과태료 규칙표: 기본·상습 가산·상한·적용배제', () => {
  assert.equal(assess({ adType: '입간판' }).fineAmount, 250_000);
  assert.equal(assess({ adType: '에어라이트', repeatCount: 4 }).fineAmount, 600_000);
  assert.ok(assess({ adType: '현수막', repeatCount: 99 }).fineAmount <= FINE_CAP);
  const ex = assess({ adType: '현수막', text: '○○당 국회의원 후보 의정보고' });
  assert.equal(ex.exempt, true);
  assert.equal(ex.fineAmount, 0);
  assert.equal(normalizeType('풍선 간판'), '에어라이트');
});

test('오토콜: 누적 횟수별 발신 주기와 게시 집중 시간대', () => {
  assert.equal(callPlan(14).minutes, 15);
  assert.equal(callPlan(7).minutes, 30);
  assert.equal(callPlan(1).minutes, 60);
  const peak = peakPattern(['2026-11-27 22:10', '2026-11-28 23:40', '2026-11-21 22:30']);
  assert.match(peak, /금|토/);
  assert.match(peak, /21:00/);
});

test('동선 최적화: 모든 지점을 한 번씩 방문하고, 2-opt 결과가 단순 순서보다 길지 않다', () => {
  const pts = [
    { id: 'a', x: 68, y: 36 }, { id: 'b', x: 24, y: 66 }, { id: 'c', x: 55, y: 26 },
    { id: 'd', x: 60, y: 22 }, { id: 'e', x: 74, y: 18 }, { id: 'f', x: 46, y: 42 },
  ];
  const r = optimizeRoute({ id: 'S', x: 42, y: 52 }, pts);
  assert.deepEqual([...r.order].sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.ok(r.length <= r.greedyLength + 1e-9);
  assert.equal(r.points[0].id, 'S');
});
