// 탭 3 — 상습 광고주 자동 경고 발신(오토콜) 관제. 실제 전화는 걸지 않는다.
// 서버(/api/autocall)가 게시 시각 기록으로 취약 시간대를 찾고, 누적 횟수로 발신 주기를 정하며, AI 가 안내 음성 문구를 만든다.

function renderAutoCalls() {
  document.getElementById('autocall-grid').innerHTML = autoCalls
    .map((rec, index) => {
      const badgeClass = rec.status === '경고발신완료' ? 'status-approved' : 'status-unreviewed';
      const script = rec.script
        ? `<div class="call-script"><div class="ai-sub">AI 생성 경고 안내문 <span class="engine-tag ${rec.engineMode === 'AI' ? 'engine-ai' : 'engine-sim'}">${escapeHtml(rec.engineText || '')}</span></div>“${escapeHtml(rec.script)}”</div>`
        : '';
      return `
        <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="badge type-banner">누적 적발 ${rec.violationCount}회</span>
              <span class="badge ${badgeClass}">${escapeHtml(rec.status)}</span>
            </div>
            <div style="font-size:15px; font-weight:800; margin-top:10px;">${escapeHtml(rec.advertiser)}</div>
            <div style="font-size:12px; font-weight:700; color:#1d4ed8; margin-top:2px;">${escapeHtml(rec.phone)}</div>
            <div class="autocall-info">
              <div><strong>주요 위반 권역:</strong> ${escapeHtml(rec.hotspot)}</div>
              <div><strong>게시 집중 시간대:</strong> ${escapeHtml(rec.peakHours)}</div>
              <div><strong>권장 발신주기:</strong> ${escapeHtml(rec.callInterval)}</div>
              <div><strong>금일 경고 발신횟수:</strong> ${rec.callCount}회</div>
            </div>
            ${script}
          </div>
          <button class="btn btn-dark btn-block" id="call-btn-${index}" onclick="triggerAutoCall(${index})">
            📞 경고 안내 생성 · 모의 발신
          </button>
        </div>`;
    })
    .join('');
}

async function triggerAutoCall(index) {
  const rec = autoCalls[index];
  const btn = document.getElementById('call-btn-' + index);
  btn.disabled = true;
  btn.textContent = '⏳ 발신 계획·안내문 생성 중...';
  const r = await api('autocall', { advertiser: rec.advertiser, phone: rec.phone, violationCount: rec.violationCount, times: rec.times || [] });
  if (r.ok) {
    const d = r.data;
    if (d.peak) rec.peakHours = `${d.peak} (게시 기록 분석)`;
    rec.callInterval = `${d.plan.interval} (${d.plan.tier})`;
    rec.script = d.script;
    rec.engineMode = d.engine.mode;
    rec.engineText = engineLabel(d.engine);
  } else {
    rec.script = '안녕하십니까, 화성특례시 도시경관과입니다. 허가·신고 없이 게시된 광고물이 확인되어 자진 철거를 요청드립니다.';
    rec.engineMode = '브라우저';
    rec.engineText = '브라우저 시연';
  }
  rec.status = '경고발신완료';
  rec.callCount += 1;
  addAuditLog(rec.id, '오토콜 경고 모의 발신', `${rec.advertiser} · ${rec.callInterval} · ${rec.engineText}`, '지능형 오토콜 관제 (모의)');
  renderAutoCalls();
  saveState();
}
