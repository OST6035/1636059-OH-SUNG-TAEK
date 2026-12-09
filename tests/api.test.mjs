// API 시험: 키가 없을 때(시연 모드)와 AI 가 답할 때(가짜 Gemini) 모두 화면이 쓸 수 있는 형식인지
import test from 'node:test';
import assert from 'node:assert/strict';
import { call, mockGemini } from './helpers.mjs';
import analyze from '../api/analyze.js';
import chat from '../api/chat.js';
import route from '../api/route.js';
import autocall from '../api/autocall.js';
import status from '../api/status.js';
import { resetModelCache } from '../api/_lib/ai.js';

const KEYS = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'CLAUDE_API_KEY', 'GEMINI_MODEL', 'AI_ORDER'];
const clearKeys = () => {
  KEYS.forEach((k) => delete process.env[k]);
  resetModelCache();
};

const SAMPLE = { district: '병점동', address: '화성시 병점동 000-0', adType: '입간판', extractedText: '집중관리반 모집', advertiser: '가상독서실', phone: '010-0000-7788', detectedAt: '2026-12-02 14:00', confidence: 93.9 };

test('status: 키 값은 내보내지 않고 있는지만 알린다', async () => {
  clearKeys();
  process.env.GEMINI_API_KEY = 'secret-key-value';
  const r = await call(status, { method: 'GET' });
  assert.equal(r.status, 200);
  assert.equal(r.json.aiReady, true);
  assert.ok(!JSON.stringify(r.json).includes('secret-key-value'));
  clearKeys();
});

test('analyze(키 없음): 시연 모드로 초안을 만든다', async () => {
  clearKeys();
  const r = await call(analyze, { body: { sample: SAMPLE } });
  assert.equal(r.status, 200);
  assert.equal(r.json.engine.mode, '시연');
  assert.equal(r.json.result.adType, '입간판');
  assert.equal(r.json.result.fineAmount, 250_000);
  assert.ok(r.json.basis.length >= 2);
});

test('analyze: 사진 형식이 아니면 400', async () => {
  const r = await call(analyze, { body: { image: 'data:text/plain;base64,AAAA' } });
  assert.equal(r.status, 400);
});

test('analyze(가짜 Gemini, 사진): AI 가 뽑은 사실 + 서버 규칙표 금액, 사진이 요청에 실린다', async () => {
  clearKeys();
  process.env.GEMINI_API_KEY = 'k';
  const m = mockGemini(() => ({
    isAd: true, adType: '현수막', text: '창고 대방출 70%', advertiser: 'OO가구', phone: '010-0000-1003',
    placement: '가로수·전봇대·신호등', hasPermitStamp: false, confidence: 91, reasons: ['가로수에 묶인 현수막'],
  }));
  try {
    const img = 'data:image/jpeg;base64,' + Buffer.from('fake').toString('base64');
    const r = await call(analyze, { body: { image: img, sample: { district: '병점동' }, repeatCount: 3 } });
    assert.equal(r.json.engine.mode, 'AI');
    assert.equal(r.json.engine.provider, 'Gemini');
    assert.equal(r.json.result.adType, '현수막');
    assert.equal(r.json.result.fineAmount, 450_000); // 300,000 × 1.5
    const gen = m.calls.find((c) => c.url.includes(':generateContent'));
    assert.ok(gen.body.contents[0].parts.some((p) => p.inline_data && p.inline_data.mime_type === 'image/jpeg'));
  } finally {
    m.restore();
    clearKeys();
  }
});

test('analyze(가짜 Gemini): 정당 현수막은 과태료 0원 + 적용배제 주의', async () => {
  process.env.GEMINI_API_KEY = 'k';
  const m = mockGemini(() => ({ isAd: true, adType: '현수막', text: '○○당 의정보고회', advertiser: '○○당', phone: '', placement: '보행로·차도', confidence: 95, reasons: [] }));
  try {
    const r = await call(analyze, { body: { sample: SAMPLE } });
    assert.equal(r.json.result.fineAmount, 0);
    assert.ok(r.json.result.flags.some((f) => f.includes('적용배제')));
  } finally {
    m.restore();
    clearKeys();
  }
});

test('chat(가짜 Gemini): 질문의 전화번호는 가려서 보내고, 없는 근거 번호는 버린다', async () => {
  process.env.GEMINI_API_KEY = 'k';
  const m = mockGemini(() => ({ answer: '지정게시대를 이용해야 합니다.', cites: ['S1', 'S9'] }));
  try {
    const r = await call(chat, { body: { q: '현수막 지정게시대 어떻게 써요? 제 번호 010-9876-5432' } });
    assert.equal(r.json.engine.mode, 'AI');
    assert.equal(r.json.cites.length, 1);
    assert.equal(r.json.cites[0].id, 'GG-12');
    const sent = JSON.stringify(m.calls.find((c) => c.url.includes(':generateContent')).body);
    assert.ok(!sent.includes('9876-5432'));
  } finally {
    m.restore();
    clearKeys();
  }
});

test('chat(키 없음): 조문 원문으로 답하고, 관련 없는 질문은 「찾지 못함」', async () => {
  clearKeys();
  const a = await call(chat, { body: { q: '불법 현수막 과태료 얼마예요' } });
  assert.equal(a.json.cites[0].id, 'LAW-20');
  const b = await call(chat, { body: { q: '오늘 점심 메뉴 추천' } });
  assert.equal(b.json.cites.length, 0);
  const c = await call(chat, { body: { q: '' } });
  assert.equal(c.status, 400);
});

test('route / autocall: 형식 확인', async () => {
  const r = await call(route, { body: { points: [{ id: 'x', x: 10, y: 10 }, { id: 'y', x: 90, y: 90 }] } });
  assert.deepEqual(r.json.order, ['x', 'y']);
  const bad = await call(route, { body: {} });
  assert.equal(bad.status, 400);
  clearKeys();
  const a = await call(autocall, { body: { advertiser: '가상', phone: '010-0000-1001', violationCount: 14, times: ['2026-11-27 22:10'] } });
  assert.equal(a.json.plan.minutes, 15);
  assert.equal(a.json.target, '010-****-1001');
  assert.equal(a.json.simulated, true);
});

test('GET 으로 분석 요청하면 405', async () => {
  const r = await call(analyze, { method: 'GET' });
  assert.equal(r.status, 405);
});

test('Gemini: 헤더 방식이 401 이면 ?key= 방식으로 재시도하고, 오류에 키가 남지 않는다', async () => {
  clearKeys();
  process.env.GEMINI_API_KEY = 'AQ.secret';
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const viaHeader = init.headers && init.headers['x-goog-api-key'];
    if (viaHeader) return new Response('{"error":{"code":401}}', { status: 401 });
    if (u.includes('/models?')) return new Response(JSON.stringify({ models: [{ name: 'models/gemini-9.9-flash', supportedGenerationMethods: ['generateContent'] }] }), { status: 200 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"네","cites":["S1"]}' }] } }] }), { status: 200 });
  };
  try {
    const r = await call(chat, { body: { q: '현수막 지정게시대' } });
    assert.equal(r.json.engine.mode, 'AI');
    globalThis.fetch = async () => new Response('bad key=AQ.secret', { status: 401 });
    const s = await call(status, { method: 'GET', body: undefined });
    assert.ok(!JSON.stringify(s.json).includes('AQ.secret'));
  } finally {
    globalThis.fetch = original;
    clearKeys();
  }
});

test('Gemini: 첫 모델이 503(붐빔)이면 다음 모델로 넘어간다', async () => {
  clearKeys();
  process.env.GEMINI_API_KEY = 'k';
  const original = globalThis.fetch;
  const used = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/models?')) {
      return new Response(JSON.stringify({ models: ['gemini-9-flash', 'gemini-9-flash-lite', 'gemini-9-pro', 'gemini-embedding-1'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }), { status: 200 });
    }
    const model = u.split('/models/')[1].split(':')[0];
    used.push(model);
    if (model === process.env.BUSY_MODEL) return new Response('{"error":{"code":503,"message":"high demand"}}', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"네","cites":["S1"]}' }] } }] }), { status: 200 });
  };
  try {
    process.env.BUSY_MODEL = 'gemini-9-flash-lite';
    const r = await call(chat, { body: { q: '현수막 지정게시대' } });
    assert.equal(r.json.engine.mode, 'AI');
    // lite 가 먼저 → 붐빔(503) → 한 번 재시도 → 다음 후보 flash
    assert.deepEqual(used, ['gemini-9-flash-lite', 'gemini-9-flash-lite', 'gemini-9-flash']);
    assert.equal(r.json.engine.model, 'gemini-9-flash');
    delete process.env.BUSY_MODEL;
  } finally {
    globalThis.fetch = original;
    clearKeys();
  }
});
