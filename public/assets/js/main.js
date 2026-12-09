// 시작 — 탭 전환, KPI, 서버 엔진 상태 확인, 첫 화면 그리기

function switchTab(tabName) {
  document.querySelectorAll('.tab-panel').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  document.getElementById('tab-' + tabName).classList.add('active');
}

function updateKPI() {
  document.getElementById('kpi-total').textContent = cases.length + '건';
  document.getElementById('kpi-pending').textContent = cases.filter((c) => c.status === '미검토' || c.status === '검토중').length + '건';
  document.getElementById('kpi-approved').textContent = cases.filter((c) => c.status === '승인완료').length + '건';
  document.getElementById('kpi-rejected').textContent = cases.filter((c) => c.status === '반려(오탐지)').length + '건';
}

async function checkEngine() {
  const pill = document.getElementById('engine-status');
  const r = await api('status', null, { timeout: 8000 });
  if (!r.ok) {
    pill.className = 'engine-pill engine-off';
    pill.textContent = '서버 없음 · 브라우저 시연 모드';
    pill.title = 'GitHub Pages 처럼 서버가 없는 곳에서 열렸습니다. Vercel 주소에서 열면 실제 AI 를 씁니다.';
    return;
  }
  const ready = r.data.ai.filter((p) => p.ready).map((p) => p.name);
  pill.className = 'engine-pill ' + (ready.length ? 'engine-on' : 'engine-sim');
  pill.textContent = ready.length ? `AI 연결됨 · ${ready.join(' → ')}` : `서버 연결됨 · AI 키 없음(시연 모드)`;
  pill.title = `${r.data.platform} 서버 · 법령 API ${r.data.lawApi ? '연결' : '미연결'}`;
}

function initResetButton() {
  const host = document.querySelector('.banner-right');
  if (!host) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'reset-btn';
  b.textContent = '↺ 시연 데이터 초기화';
  b.addEventListener('click', () => {
    if (window.confirm('결재·신고 내역을 처음 상태로 되돌릴까요?')) resetDemo();
  });
  host.appendChild(b);
}

updateKPI();
renderDashboard();
loadInspectionCase();
renderAuditLogs();
renderAutoCalls();
renderChat();
initResetButton();
checkEngine();
