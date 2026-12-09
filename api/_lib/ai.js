// AI 호출 — GEMINI_API_KEY → GROQ_API_KEY → CLAUDE_API_KEY 순서(AI_ORDER 로 바꿀 수 있음).
// 앞이 실패하면(키 없음 · 오류 · 시간 초과) 다음으로 넘어가고, 누가 답했는지와 실패 이유를 함께 돌려준다.
// 모델 이름은 코드에 고정하지 않는다: *_MODEL 환경변수가 있으면 그것을, 없으면 키로 모델 목록을 조회해 고른다.
// 외부 패키지 없이 fetch 만 쓴다(Node 20+).
import { env } from './http.js';

export const TIMEOUT_MS = 25_000;
const modelCache = {};

export class AIError extends Error {
  constructor(reason, detail) {
    super(detail || reason);
    this.reason = reason; // 키 없음 | 승인 안 됨 | 사용량 초과 | 시간 초과 | 모델 없음 | 오류
  }
}

function reasonFromStatus(s) {
  if (s === 401 || s === 403) return '승인 안 됨';
  if (s === 404) return '모델 없음';
  if (s === 429) return '사용량 초과';
  if (s === 500 || s === 502 || s === 503 || s === 504) return '과부하';
  return '오류';
}

async function httpJson(url, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') throw new AIError('시간 초과', `${TIMEOUT_MS / 1000}초 안에 응답 없음`);
    throw new AIError('오류', `연결 실패: ${e.message}`);
  }
  const text = await res.text();
  if (!res.ok) throw new AIError(reasonFromStatus(res.status), `HTTP ${res.status} ${text.replace(/key=[^&\s"]+/g, 'key=***').slice(0, 220)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new AIError('오류', '응답이 JSON 이 아님');
  }
}

function pick(ids, prefs) {
  for (const re of prefs) {
    const hit = ids.find((id) => re.test(id));
    if (hit) return hit;
  }
  return null;
}

// image: { mime: 'image/jpeg', data: '<base64>' } | null
function splitDataUrl(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  return m ? { mime: m[1], data: m[2] } : null;
}
export { splitDataUrl };

// ── Gemini ─────────────────────────────────────────────
// 키 전달 방식: 기본은 x-goog-api-key 헤더. 새 형식(AQ.) 키가 헤더로 거절되면 ?key= 방식으로 한 번 더 시도하고, 성공한 방식을 기억한다.
let geminiAuth = 'header';
async function geminiFetch(url, init, key) {
  const withAuth = (mode) => {
    if (mode === 'header') return [url, { ...init, headers: { ...(init.headers || {}), 'x-goog-api-key': key } }];
    const u = url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
    return [u, init];
  };
  try {
    return await httpJson(...withAuth(geminiAuth));
  } catch (e) {
    if (e.reason !== '승인 안 됨' && !/HTTP 400/.test(e.message)) throw e;
    const other = geminiAuth === 'header' ? 'query' : 'header';
    const r = await httpJson(...withAuth(other));
    geminiAuth = other;
    return r;
  }
}

// 쓸 수 있는 Gemini 모델 후보를 순서대로(정식 flash → 미리보기 flash → 그 밖). 한 모델이 붐비면(503) 다음 후보로 넘어간다.
async function geminiCandidates(key) {
  if (env('GEMINI_MODEL')) return [env('GEMINI_MODEL')];
  if (modelCache.geminiList) return modelCache.geminiList;
  const data = await geminiFetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {}, key);
  const ids = (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => /^gemini/.test(id) && !/image|tts|embedding|aqa|live|audio|native|thinking-exp|robotics|computer-use/i.test(id))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  // 짧은 JSON·사진 판독에는 빠른 flash-lite 가 충분하고 덜 붐빈다 → lite 우선, 그다음 flash, 미리보기·pro 는 뒤로
  const score = (id) => (/flash/.test(id) ? 0 : 10) + (/lite/.test(id) ? 0 : 2) + (/preview|exp/.test(id) ? 4 : 0) + (/latest/.test(id) ? 1 : 0);
  const list = ids.sort((a, b) => score(a) - score(b)).slice(0, 4);
  if (!list.length) throw new AIError('모델 없음', '사용할 수 있는 Gemini 모델이 없음');
  return (modelCache.geminiList = list);
}

async function callGemini(key, args) {
  const listed = await geminiCandidates(key);
  // 목록 모델이 모두 붐빌 때를 대비해 Google 이 제공하는 「최신 별칭」도 뒤에 붙인다
  const models = [...new Set([...listed, ...(env('GEMINI_MODEL') ? [] : ['gemini-flash-lite-latest', 'gemini-flash-latest'])])].slice(0, 5);
  const fails = [];
  const started = Date.now();
  for (let i = 0; i < models.length; i++) {
    if (Date.now() - started > 30_000) break; // 서버 함수 제한 시간(60초) 안에 끝내기 위해
    const model = models[i];
    try {
      return await callGeminiModel(key, model, args);
    } catch (e) {
      fails.push(`${model} ${e.reason}`);
      if (!['과부하', '사용량 초과', '모델 없음', '시간 초과'].includes(e.reason)) throw e;
      if (i === 0 && e.reason === '과부하') {
        await new Promise((r) => setTimeout(r, 1200)); // 붐빔은 잠깐 뒤 풀리는 경우가 많아 첫 모델은 한 번 더
        try {
          return await callGeminiModel(key, model, args);
        } catch (e2) {
          fails.push(`${model}(재시도) ${e2.reason}`);
        }
      }
    }
  }
  const reasons = fails.map((f) => f.split(' ').pop());
  const reason = reasons.every((r) => r === '과부하') ? '과부하' : reasons.includes('사용량 초과') ? '사용량 초과' : reasons[reasons.length - 1];
  throw new AIError(reason, `모든 모델 실패: ${fails.join(', ')}`);
}

async function callGeminiModel(key, model, { system, user, image }) {
  const parts = [{ text: user }];
  if (image) parts.unshift({ inline_data: { mime_type: image.mime, data: image.data } });
  try {
    const data = await geminiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    }, key);
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new AIError('오류', `빈 응답(${data.candidates?.[0]?.finishReason ?? data.promptFeedback?.blockReason ?? '이유 없음'})`);
    return { text, model };
  } catch (e) {
    e.message = `${model}: ${e.message}`;
    throw e;
  }
}

// ── Groq (OpenAI 호환) ─────────────────────────────────
const GROQ_TEXT = [/llama-3\.3-70b/, /gpt-oss-120b/, /llama-4/, /70b/, /qwen/];
const GROQ_VISION = [/llama-4-scout/, /llama-4-maverick/, /vision/, /llama-4/];
const GROQ_SKIP = /whisper|guard|tts|distil|playai|orpheus|compound/i;
async function groqModel(key, vision, refresh) {
  const forced = env(vision ? 'GROQ_VISION_MODEL' : 'GROQ_MODEL');
  if (forced) return forced;
  const slot = vision ? 'groqV' : 'groq';
  if (modelCache[slot] && !refresh) return modelCache[slot];
  const data = await httpJson('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${key}` } });
  const ids = (data.data || []).filter((m) => m.active !== false).map((m) => m.id).filter((id) => !GROQ_SKIP.test(id));
  const model = pick(ids, vision ? GROQ_VISION : GROQ_TEXT);
  if (!model) throw new AIError('모델 없음', vision ? '사진을 읽을 수 있는 Groq 모델이 없음' : 'Groq 대화 모델이 없음');
  return (modelCache[slot] = model);
}
async function callGroq(key, { system, user, image }, retried = false) {
  const model = await groqModel(key, !!image, retried);
  const content = image
    ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.data}` } }]
    : user;
  try {
    const data = await httpJson('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content }],
      }),
    });
    return { text: data.choices?.[0]?.message?.content ?? '', model };
  } catch (e) {
    if (e.reason === '모델 없음' && !retried) return callGroq(key, { system, user, image }, true);
    throw e;
  }
}

// ── Claude (Anthropic Messages API) ────────────────────
const CLAUDE_PREF = [/haiku/, /sonnet/, /opus/, /claude/];
async function claudeModel(key, refresh) {
  if (env('CLAUDE_MODEL')) return env('CLAUDE_MODEL');
  if (modelCache.claude && !refresh) return modelCache.claude;
  const data = await httpJson('https://api.anthropic.com/v1/models?limit=100', {
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
  });
  const model = pick((data.data || []).map((m) => m.id), CLAUDE_PREF);
  if (!model) throw new AIError('모델 없음', 'Claude 모델 목록이 비어 있음');
  return (modelCache.claude = model);
}
async function callClaude(key, { system, user, image }, retried = false) {
  const model = await claudeModel(key, retried);
  const content = [{ type: 'text', text: user }];
  if (image) content.unshift({ type: 'image', source: { type: 'base64', media_type: image.mime, data: image.data } });
  try {
    const data = await httpJson('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 1500, system, messages: [{ role: 'user', content }] }),
    });
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { text, model: data.model || model };
  } catch (e) {
    if (e.reason === '모델 없음' && !retried && !env('CLAUDE_MODEL')) return callClaude(key, { system, user, image }, true);
    throw e;
  }
}

export const PROVIDERS = {
  gemini: { name: 'Gemini', env: 'GEMINI_API_KEY', call: callGemini },
  groq: { name: 'Groq', env: 'GROQ_API_KEY', call: callGroq },
  claude: { name: 'Claude', env: 'CLAUDE_API_KEY', call: callClaude },
};

export function order() {
  const raw = env('AI_ORDER') || 'gemini,groq,claude';
  return raw.split(',').map((s) => s.trim().toLowerCase()).filter((s) => PROVIDERS[s]);
}

export function configured() {
  return order().map((k) => ({ key: k, name: PROVIDERS[k].name, ready: !!env(PROVIDERS[k].env) }));
}

export function extractJson(text) {
  const s = String(text || '').replace(/```(?:json)?/g, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new AIError('오류', 'JSON 형식 답이 아님');
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    throw new AIError('오류', 'JSON 해석 실패');
  }
}

/**
 * 순서대로 부르고, 처음 성공한 공급자의 JSON 을 돌려준다.
 * @returns {{ ok:true, json:any, provider:string, model:string, tried:object[] } | { ok:false, tried:object[] }}
 */
export async function callAI({ system, user, image = null, validate = (x) => x }) {
  const tried = [];
  for (const k of order()) {
    const p = PROVIDERS[k];
    const key = env(p.env);
    if (!key) {
      tried.push({ provider: p.name, reason: '키 없음' });
      continue;
    }
    try {
      const { text, model } = await p.call(key, { system, user, image });
      const json = validate(extractJson(text));
      return { ok: true, json, provider: p.name, model, tried };
    } catch (e) {
      tried.push({ provider: p.name, reason: e.reason || '형식 오류', detail: String(e.message || '').slice(0, 200) });
    }
  }
  return { ok: false, tried };
}

// 진단용: 시도할 Gemini 모델 후보(이름만)
export async function geminiPlan() {
  const key = env('GEMINI_API_KEY');
  if (!key) return [];
  try {
    return await geminiCandidates(key);
  } catch (e) {
    return [`목록 조회 실패: ${e.reason}`];
  }
}

// 시험용: 모델 목록 기억을 비운다
export function resetModelCache() {
  for (const k of Object.keys(modelCache)) delete modelCache[k];
}
