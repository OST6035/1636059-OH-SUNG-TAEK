// 공통 도구 — 모든 화면 스크립트가 먼저 불러 쓰는 함수들

// HTML 특수문자 이스케이프 (사용자 입력 보안 처리)
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function won(n) {
  return Number(n || 0).toLocaleString() + '원';
}

function nowStamp(withSeconds = true) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const base = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return withSeconds ? `${base}:${pad(now.getSeconds())}` : base;
}

// 서버 API 호출 — 실패해도 예외를 던지지 않고 { ok:false } 를 돌려준다.
// GitHub Pages 처럼 서버가 없는 곳에서 열면 각 화면이 브라우저 안 시연 로직으로 자동 전환된다.
async function api(path, body, { method = body ? 'POST' : 'GET', timeout = 40000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch('/api/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) return { ok: false, offline: true, error: '서버 API 없음' };
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error || `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, offline: true, error: e.name === 'AbortError' ? '응답 시간 초과' : '서버에 연결할 수 없음' };
  } finally {
    clearTimeout(timer);
  }
}

// 엔진 표시 문구 — 화면 곳곳의 작은 배지에 「누가 답했는지」를 보여 준다(투명성)
// AI 가 실패한 이유를 짧게(예: "Gemini: 승인 안 됨 · Groq: 키 없음")
function engineReasons(engine) {
  if (!engine || !Array.isArray(engine.tried) || !engine.tried.length) return '';
  return engine.tried.map((t) => `${t.provider}: ${t.reason}${t.detail ? ' (' + String(t.detail).slice(0, 90) + ')' : ''}`).join(' · ');
}

function engineLabel(engine) {
  if (!engine) return '브라우저 시연';
  if (engine.mode === 'AI') return `AI · ${engine.provider}${engine.model ? ' (' + engine.model + ')' : ''}`;
  return '시연 모드(AI 미연결)';
}

function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2600);
}

// 업로드 사진을 긴 변 1024px JPEG 로 줄인다(전송량·AI 사용량 절약, 원본은 서버에 저장하지 않음)
function shrinkImage(file, max = 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('사진을 읽지 못했습니다'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 형식이 아닙니다'));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
