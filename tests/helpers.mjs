// 테스트용 가짜 요청·응답 — Vercel 함수 핸들러를 서버 없이 바로 부른다.
export async function call(handler, { method = 'POST', body, headers = {} } = {}) {
  const req = { method, body, headers, socket: { remoteAddress: `t-${Math.random()}` } };
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(s) { this.raw = s; },
  };
  await handler(req, res);
  return { status: res.statusCode, json: res.raw ? JSON.parse(res.raw) : null, headers: res.headers };
}

// fetch 를 가짜로 바꿔 Gemini 응답을 흉내 낸다. reply(prompt) 가 돌려준 객체를 JSON 문자열로 감싼다.
export function mockGemini(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    if (String(url).includes('/models?')) {
      return new Response(JSON.stringify({ models: [{ name: 'models/gemini-9.9-flash', supportedGenerationMethods: ['generateContent'] }] }), { status: 200 });
    }
    const body = JSON.parse(init.body);
    const text = JSON.stringify(reply(body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}
