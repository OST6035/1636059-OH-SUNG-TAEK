// 요청·응답 공통 도구 — Vercel 함수와 로컬 server.js 양쪽에서 똑같이 동작하게 한다.

export function env(name) {
  const v = process.env[name];
  return typeof v === 'string' ? v.trim() : '';
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// Vercel 은 req.body 를 미리 파싱해 주지만, 로컬 node http 는 직접 읽어야 한다.
export async function readJson(req, limitBytes = 6 * 1024 * 1024) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') return req.body ? JSON.parse(req.body) : {};
    return req.body || {};
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limitBytes) throw Object.assign(new Error('요청이 너무 큽니다'), { status: 413 });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export function allow(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  send(res, 405, { error: `${methods.join('/')} 만 받습니다` });
  return false;
}

// 아주 단순한 호출 제한(인스턴스 메모리 기준) — 시연 중 버튼 연타로 무료 AI 사용량이 바닥나는 것을 막는다.
const hits = new Map();
export function rateLimited(req, res, max = 20, windowMs = 60_000) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  if (list.length > max) {
    send(res, 429, { error: '잠시 후 다시 시도해 주세요(1분 호출 한도 초과)' });
    return true;
  }
  return false;
}

// 모든 핸들러를 감싸 예외를 JSON 으로 돌려준다.
export function handler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      const status = e.status || (e instanceof SyntaxError ? 400 : 500);
      send(res, status, { error: status === 400 ? 'JSON 형식이 아닙니다' : e.message || '서버 오류' });
    }
  };
}
