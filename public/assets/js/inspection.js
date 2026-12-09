// 탭 2 — 현장 채증 AI 분석(/api/analyze) → 공무원 검증·수정 → 최종 결재 또는 오탐지 반려(감사 로그 기록)

let selectedCaseId = cases[0] ? cases[0].id : null;
let selectedPresetIndex = 0;
let uploadedImage = null; // 업로드한 사진(축소본 dataURL). 서버에 저장하지 않고 분석 요청에만 쓴다.

function openCaseInInspection(caseId) {
  selectedCaseId = caseId;
  loadInspectionCase();
  switchTab('inspection');
}

function onSelectCaseDropdown(caseId) {
  selectedCaseId = caseId;
  loadInspectionCase();
}

function loadInspectionCase() {
  const target = cases.find((c) => c.id === selectedCaseId) || cases[0];
  if (!target) return;
  selectedCaseId = target.id;

  document.getElementById('case-selector').innerHTML = cases
    .map(
      (c) => `
      <option value="${escapeHtml(c.id)}" ${c.id === target.id ? 'selected' : ''}>
        [${escapeHtml(c.status)}] ${escapeHtml(c.id)} - ${escapeHtml(c.district)} (${escapeHtml(c.adType)})
      </option>`
    )
    .join('');

  document.getElementById('insp-case-id').textContent = '사건번호 ' + target.id;
  const statusBadge = document.getElementById('insp-case-status');
  statusBadge.textContent = '현재 상태: ' + target.status;
  statusBadge.className = 'badge ' + getStatusClass(target.status);

  document.getElementById('vision-confidence').textContent = target.confidence ? '탐지신뢰도 ' + target.confidence + '%' : 'AI 분석 대기';
  document.getElementById('vision-obj-title').textContent = `감지 객체: ${target.adType} (${target.district})`;
  document.getElementById('vision-extracted-text').textContent = `“${target.extractedText}”`;
  document.getElementById('vision-contact-info').textContent = `추출 연락처: ${target.phone || '없음'} · 광고주: ${target.advertiser}`;

  document.getElementById('edit-advertiser').value = target.advertiser;
  document.getElementById('edit-phone').value = target.phone;
  document.getElementById('edit-adtype').value = target.adType;
  document.getElementById('edit-fine').value = target.fineAmount;
  document.getElementById('edit-address').value = target.address;
  document.getElementById('edit-rule').value = target.violationRule;

  renderOfficialDoc(target);
  renderAiResult(target);
}

function renderOfficialDoc(target) {
  document.getElementById('doc-badge-id').textContent = target.id;
  document.getElementById('doc-advertiser').textContent = target.advertiser;
  document.getElementById('doc-phone').textContent = target.phone || '-';
  document.getElementById('doc-datetime-addr').textContent = `${target.detectedAt} / ${target.address}`;
  document.getElementById('doc-adtype').textContent = target.adType;
  document.getElementById('doc-rule').textContent = target.violationRule;
  document.getElementById('doc-fine').textContent = `금 ${Number(target.fineAmount).toLocaleString()}원정`;

  const stampBox = document.getElementById('doc-stamp-box');
  if (target.status === '승인완료') {
    stampBox.className = 'stamp-approved';
    stampBox.innerHTML = '<span>화성특례</span><span>시장직인</span><span style="font-size:8px;margin-top:1px;">[전자결재]</span>';
  } else {
    stampBox.className = 'stamp-placeholder';
    stampBox.innerHTML = '결재 승인 시<br />직인 날인';
  }

  const rejectBanner = document.getElementById('doc-reject-banner');
  if (target.status === '반려(오탐지)') {
    rejectBanner.style.display = 'block';
    rejectBanner.innerHTML = `<strong>[AI 오탐지 반려 완료]</strong> 사유: ${escapeHtml(target.rejectReason)} (재학습 데이터셋 반영)`;
  } else {
    rejectBanner.style.display = 'none';
  }
}

// AI 판단 근거 상자 — 판단 이유·주의 표시·적용 조문·과태료 산정 과정·응답한 엔진을 보여 준다
function renderAiResult(target) {
  const box = document.getElementById('ai-result-box');
  const a = target.ai;
  if (!a) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const flags = (a.flags || []).map((f) => `<li class="flag">⚠ ${escapeHtml(f)}</li>`).join('');
  const reasons = (a.reasons || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('');
  const steps = (a.fineSteps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  const basis = (a.basis || [])
    .map(
      (b) => `<details><summary>${escapeHtml(b.law.replace('옥외광고물 등의 관리와 옥외광고산업 진흥에 관한 법률', '옥외광고물법'))} ${escapeHtml(b.article)}</summary>
        <p>${escapeHtml(b.text)}</p><a href="${escapeHtml(b.source)}" target="_blank" rel="noopener">출처 열기</a></details>`
    )
    .join('');
  box.innerHTML = `
    <div class="ai-result-head">
      <strong>AI 판단 근거</strong>
      <span class="engine-tag ${a.engine && a.engine.mode === 'AI' ? 'engine-ai' : 'engine-sim'}">${escapeHtml(engineLabel(a.engine))}</span>
    </div>
    <div class="ai-meta">입력: ${escapeHtml((a.engine && a.engine.input) || '-')} · 설치 위치: ${escapeHtml(a.placement || '-')} · 분석 ${escapeHtml(a.at || '')}</div>
    ${a.engine && a.engine.mode !== 'AI' && engineReasons(a.engine) ? `<div class="ai-meta ai-fail">AI 연결 실패 이유: ${escapeHtml(engineReasons(a.engine))}</div>` : ''}
    ${flags ? `<ul class="ai-list">${flags}</ul>` : ''}
    ${reasons ? `<div class="ai-sub">판단 이유</div><ul class="ai-list">${reasons}</ul>` : ''}
    ${steps ? `<div class="ai-sub">과태료 초안 산정(서버 규칙표 · 시연 기준)</div><ul class="ai-list">${steps}</ul>` : ''}
    ${basis ? `<div class="ai-sub">적용 근거 조문</div><div class="ai-basis">${basis}</div>` : ''}
    <div class="ai-note">AI는 사실만 추출하고, 법령 근거·금액은 서버 규칙표가 정하며, 처분은 담당 공무원이 결재합니다.</div>`;
}

function syncFormToDoc() {
  const target = cases.find((c) => c.id === selectedCaseId);
  if (!target) return;
  target.advertiser = document.getElementById('edit-advertiser').value;
  target.phone = document.getElementById('edit-phone').value;
  target.adType = document.getElementById('edit-adtype').value;
  target.fineAmount = Number(document.getElementById('edit-fine').value) || 0;
  target.address = document.getElementById('edit-address').value;
  target.violationRule = document.getElementById('edit-rule').value;
  if (target.status === '미검토') target.status = '검토중';

  document.getElementById('vision-obj-title').textContent = `감지 객체: ${target.adType} (${target.district})`;
  document.getElementById('vision-contact-info').textContent = `추출 연락처: ${target.phone} · 광고주: ${target.advertiser}`;
  // 입력 중 커서가 튀지 않도록 폼은 다시 그리지 않고 공문서·목록만 갱신
  renderOfficialDoc(target);
  const statusBadge = document.getElementById('insp-case-status');
  statusBadge.textContent = '현재 상태: ' + target.status;
  statusBadge.className = 'badge ' + getStatusClass(target.status);
  renderDashboard();
  updateKPI();
  saveState();
}

function choosePreset(idx) {
  selectedPresetIndex = idx;
  uploadedImage = null;
  for (let i = 0; i < samplePresets.length; i++) {
    document.getElementById('preset-btn-' + i).classList.toggle('active', i === idx);
  }
  document.getElementById('vision-preview-box').className = 'vision-preview ' + samplePresets[idx].themeClass;
  const img = document.getElementById('uploaded-photo-preview');
  img.removeAttribute('src');
  img.style.display = 'none';
  document.getElementById('uploaded-file-badge').style.display = 'none';
}

async function handlePhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    uploadedImage = await shrinkImage(file);
  } catch (e) {
    toast(e.message);
    return;
  }
  const img = document.getElementById('uploaded-photo-preview');
  img.src = uploadedImage;
  img.style.display = 'block';
  const badge = document.getElementById('uploaded-file-badge');
  badge.style.display = 'inline-block';
  badge.textContent = '업로드 사진: ' + file.name + ' (AI 판독 대상 · 서버에 저장하지 않음)';
  document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
  runAnalysis();
}

function repeatCountFor(phone) {
  if (!phone) return 0;
  const ac = autoCalls.find((a) => a.phone === phone);
  if (ac) return ac.violationCount;
  return cases.filter((c) => c.phone === phone && c.status === '승인완료').length;
}

async function runAnalysis() {
  const btn = document.getElementById('run-ai-btn');
  const target = cases.find((c) => c.id === selectedCaseId);
  if (!target) return;
  btn.disabled = true;
  btn.textContent = uploadedImage ? '⏳ AI가 사진을 판독하는 중...' : '⏳ AI 분석 중...';

  const preset = samplePresets[selectedPresetIndex];
  const sample = uploadedImage
    ? { district: target.district, address: target.address, detectedAt: nowStamp(false) }
    : { ...preset, detectedAt: target.detectedAt };
  const r = await api('analyze', {
    image: uploadedImage || undefined,
    sample,
    repeatCount: repeatCountFor(uploadedImage ? target.phone : preset.phone),
  });

  let res;
  let engine;
  let basis = [];
  if (r.ok) {
    res = r.data.result;
    engine = r.data.engine;
    basis = r.data.basis || [];
  } else {
    // 서버 없이 열린 경우(GitHub Pages 등) — 샘플 값으로 시연
    res = { ...preset, reasons: ['서버 API 없음 — 브라우저 시연 값'], flags: uploadedImage ? ['서버가 없어 사진을 판독하지 못했습니다'] : [], fineSteps: [], placement: '-' };
    engine = { mode: '브라우저', input: '시연 샘플' };
    if (r.error && !r.offline) toast('분석 실패: ' + r.error);
  }

  if (!uploadedImage && target.district !== preset.district) {
    target.district = preset.district;
    target.address = preset.address;
    const c = DISTRICT_COORDS[preset.district];
    if (c) {
      target.mapX = c.x;
      target.mapY = c.y;
    }
  }
  target.adType = ['현수막', '에어라이트', '입간판'].includes(res.adType) ? res.adType : target.adType;
  target.advertiser = res.advertiser || target.advertiser;
  target.phone = res.phone || (uploadedImage ? '' : preset.phone);
  target.extractedText = res.extractedText || target.extractedText;
  target.violationRule = res.violationRule || target.violationRule;
  target.fineAmount = Number(res.fineAmount) || 0;
  target.confidence = Number(res.confidence) || target.confidence;
  target.status = '검토중';
  target.ai = { engine, basis, reasons: res.reasons, flags: res.flags, fineSteps: res.fineSteps, placement: res.placement, at: nowStamp() };

  addAuditLog(
    target.id,
    'AI 분석 실행',
    `${engineLabel(engine)} · 신뢰도 ${target.confidence}% · 초안 과태료 ${won(target.fineAmount)}${(res.flags || []).length ? ' · 주의 ' + res.flags.length + '건' : ''}`,
    engine.mode === 'AI' ? `AI 엔진 (${engine.provider})` : 'AI 엔진 (시연 모드)'
  );

  loadInspectionCase();
  renderDashboard();
  updateKPI();
  saveState();
  btn.disabled = false;
  btn.textContent = '✨ AI 분석 실행 (OCR + 법령 매핑)';
}

function approveCurrentCase() {
  const target = cases.find((c) => c.id === selectedCaseId);
  if (!target) return;
  if (target.status === '승인완료') return toast('이미 결재가 끝난 건입니다');
  target.status = '승인완료';
  addAuditLog(
    target.id,
    '최종 결재 및 행정처분 승인',
    `담당 공무원 최종 검토 완료 → 과태료 ${won(target.fineAmount)} 사전통지서 직인 날인`,
    '도시경관과 행정주무관 (시연계정)'
  );
  loadInspectionCase();
  renderDashboard();
  updateKPI();
  saveState();
}

function openRejectModal() {
  document.getElementById('reject-modal').classList.add('open');
}

function closeRejectModal() {
  document.getElementById('reject-modal').classList.remove('open');
}

function confirmRejectCase() {
  const target = cases.find((c) => c.id === selectedCaseId);
  if (!target) return;
  const reason = document.getElementById('reject-reason-select').value;
  target.status = '반려(오탐지)';
  target.rejectReason = reason;
  addAuditLog(target.id, 'AI 오탐지 반려 및 학습 환류', `반려 사유: [${reason}] → 오탐지 재학습 큐에 데이터 적재`, '도시경관과 행정주무관 (시연계정)');
  closeRejectModal();
  loadInspectionCase();
  renderDashboard();
  updateKPI();
  saveState();
}

function addAuditLog(caseId, action, detail, actor) {
  auditLogs.unshift({ timestamp: nowStamp(), actor, caseId, action, detail });
  if (auditLogs.length > 200) auditLogs.length = 200;
  renderAuditLogs();
  saveState();
}

function renderAuditLogs() {
  document.getElementById('audit-log-list').innerHTML = auditLogs
    .map(
      (log) => `
      <div class="audit-item">
        <div style="display:flex; justify-content:space-between; font-weight:700; color:#334155;">
          <span>[${escapeHtml(log.caseId)}] ${escapeHtml(log.action)}</span>
          <span style="color:#94a3b8; font-weight:400;">${escapeHtml(log.timestamp)}</span>
        </div>
        <div style="color:#475569; margin-top:2px;">
          처리자: <strong>${escapeHtml(log.actor)}</strong> · ${escapeHtml(log.detail)}
        </div>
      </div>`
    )
    .join('');
}
