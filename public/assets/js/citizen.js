// 탭 4 — 소상공인 인허가 안내 챗봇(/api/chat, 근거 조문 인용)과 시민 자율정비 신고

function renderChat() {
  const box = document.getElementById('chat-messages');
  box.innerHTML = chatHistory
    .map((msg) => {
      const cites = (msg.cites || [])
        .map((c) => `<a href="${escapeHtml(c.source)}" target="_blank" rel="noopener" title="${escapeHtml(c.text)}">${escapeHtml(c.law.replace('옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 법률', '옥외광고물법'))} ${escapeHtml(c.article.split(')')[0] + (c.article.includes(')') ? ')' : ''))}</a>`)
        .join('');
      return `
      <div class="msg-row ${msg.role}">
        <div class="msg-bubble">
          <div>${escapeHtml(msg.text)}</div>
          ${cites ? `<div class="msg-ref">근거: ${cites}</div>` : ''}
          ${msg.engine ? `<div class="msg-engine">${escapeHtml(engineLabel(msg.engine))}${msg.engine.mode !== 'AI' && engineReasons(msg.engine) ? ' — ' + escapeHtml(engineReasons(msg.engine)) : ''}</div>` : ''}
        </div>
      </div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;
}

// 서버가 없을 때의 안내(키워드 응답) — 근거는 data 에 없으므로 문구만
function offlineAnswer(q) {
  if (/현수막|게시대/.test(q)) return '상업용 현수막은 벽면·지정게시대·지주·가림막을 이용해서만 표시할 수 있고, 허가·신고 없이 게시하면 과태료 대상입니다. (서버 연결 시 근거 조문과 함께 안내됩니다)';
  if (/입간판|에어라이트|풍선/.test(q)) return '입간판은 통행에 방해되지 않도록 업소 건물 면에서 1m 이내에 두고, 영업시간 외에는 안으로 들여야 합니다. (서버 연결 시 근거 조문과 함께 안내됩니다)';
  return '광고물 종류(현수막·입간판·벽면 간판 등)를 넣어 물어봐 주세요. (현재 서버 연결 없음)';
}

let chatBusy = false;
async function sendChat(presetText) {
  if (chatBusy) return;
  const inputEl = document.getElementById('chat-input');
  const text = (presetText !== undefined ? presetText : inputEl.value).trim();
  if (!text) return;
  chatBusy = true;
  chatHistory.push({ role: 'user', text });
  chatHistory.push({ role: 'bot', text: '근거 조문을 찾는 중입니다…' });
  if (presetText === undefined) inputEl.value = '';
  renderChat();

  const r = await api('chat', { q: text });
  chatHistory.pop();
  if (r.ok) chatHistory.push({ role: 'bot', text: r.data.answer, cites: r.data.cites, engine: r.data.engine });
  else chatHistory.push({ role: 'bot', text: r.offline ? offlineAnswer(text) : '답변 실패: ' + r.error, engine: { mode: '브라우저' } });
  renderChat();
  chatBusy = false;
}

function handleChatSubmit(event) {
  event.preventDefault();
  sendChat();
}

function submitCitizenReport(event) {
  event.preventDefault();
  const district = document.getElementById('report-district').value;
  const adType = document.getElementById('report-adtype').value;
  const addressInput = document.getElementById('report-address').value.trim();
  const descInput = document.getElementById('report-desc').value.trim();

  const base = DISTRICT_COORDS[district] || { x: 71, y: 40 };
  const jitter = () => Math.round((Math.random() * 6 - 3) * 10) / 10; // 같은 권역 신고가 겹치지 않게
  const nextNo = Math.max(1040, ...cases.map((c) => Number(String(c.id).split('-')[2]) || 0)) + 1;
  const newId = 'HS-2026-' + nextNo;

  cases.unshift({
    id: newId,
    district,
    address: addressInput || `화성시 ${district} 인근 보행로 (시민신고 샘플)`,
    mapX: Math.min(95, Math.max(5, base.x + jitter())),
    mapY: Math.min(95, Math.max(5, base.y + jitter())),
    adType,
    source: '시민 자율정비 모바일 신고 (시연)',
    detectedAt: nowStamp(false),
    advertiser: '미확인 광고주 (AI 추출 대기)',
    phone: '',
    extractedText: descInput || '보행자 통행 방해 불법 광고물 시민 제보 접수건',
    violationRule: '옥외광고물법 제3조 위반 의심 — AI 분석 후 확정',
    fineAmount: 0,
    confidence: 0,
    status: '미검토',
    rejectReason: '',
  });

  addAuditLog(newId, '시민 자율정비 신고 접수', `[${district}] ${adType} 신고 접수 → 단속 지도·동선 및 결재 대기열 자동 반영`, '시민 참여 신고채널 (시연)');

  document.getElementById('report-address').value = '';
  document.getElementById('report-desc').value = '';
  document.getElementById('report-success-box').style.display = 'block';
  document.getElementById('report-success-text').textContent = `신고 번호 [${newId}]로 접수되었습니다. [1. 실시간 탐지 지도]의 단속 동선과 [2. 공무원 최종결재] 목록에 반영되었습니다.`;

  updateKPI();
  renderDashboard();
  loadInspectionCase();
  saveState();
}
