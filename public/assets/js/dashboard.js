// 탭 1 — 실시간 탐지 지도·목록과 단속 동선(서버 /api/route 계산)

let currentDistrict = '전체';
const ROUTE_START = { x: 42, y: 52 }; // 단속반 출발지(시청)

function getStatusClass(status) {
  if (status === '승인완료') return 'status-approved';
  if (status === '반려(오탐지)') return 'status-rejected';
  if (status === '검토중') return 'status-reviewing';
  return 'status-unreviewed';
}

function getTypeClass(adType) {
  if (adType === '현수막') return 'type-banner';
  if (adType === '에어라이트') return 'type-airlight';
  return 'type-stand';
}

function filteredCases() {
  return currentDistrict === '전체' ? cases : cases.filter((c) => c.district === currentDistrict);
}

function renderDashboard() {
  const filtered = filteredCases();
  document.getElementById('filtered-count').textContent = filtered.length;

  const markersLayer = document.getElementById('map-markers-layer');
  markersLayer.innerHTML = filtered
    .map((item, idx) => {
      const dotClass = item.adType === '현수막' ? 'dot-banner' : item.adType === '에어라이트' ? 'dot-airlight' : 'dot-stand';
      const done = item.status === '승인완료' || item.status === '반려(오탐지)';
      return `
        <button class="map-marker${done ? ' marker-done' : ''}" style="left:${item.mapX}%; top:${item.mapY}%;" onclick="openCaseInInspection('${escapeHtml(item.id)}')" title="${escapeHtml(item.district)} - ${escapeHtml(item.adType)}">
          <span class="marker-dot ${dotClass}">${idx + 1}</span>
          <span class="marker-label">${escapeHtml(item.district)} · ${escapeHtml(item.adType)}</span>
        </button>`;
    })
    .join('');

  document.getElementById('case-list-container').innerHTML = filtered
    .map(
      (item) => `
      <div class="case-item">
        <div class="case-item-top">
          <div>
            <strong style="font-size:13px;">${escapeHtml(item.district)}</strong>
            <span class="badge ${getTypeClass(item.adType)}" style="margin-left:4px;">${escapeHtml(item.adType)}</span>
          </div>
          <span class="badge ${getStatusClass(item.status)}">${escapeHtml(item.status)}</span>
        </div>
        <div class="case-item-addr">${escapeHtml(item.address)}</div>
        <div class="case-item-meta">수집원: ${escapeHtml(item.source)} · ${item.confidence ? '탐지신뢰도 ' + item.confidence + '%' : 'AI 분석 대기'}</div>
        <div class="case-item-bottom">
          <strong>예상 과태료: ${item.fineAmount ? won(item.fineAmount) : 'AI 분석 후 산정'}</strong>
          <button class="link-btn" onclick="openCaseInInspection('${escapeHtml(item.id)}')">검토·결재하기 →</button>
        </div>
      </div>`
    )
    .join('');

  scheduleRoute();
}

function setDistrictFilter(district, btnEl) {
  currentDistrict = district;
  document.querySelectorAll('#district-filters .filter-btn').forEach((b) => b.classList.remove('active'));
  btnEl.classList.add('active');
  renderDashboard();
}

// ── 단속 동선 ───────────────────────────────────────
// 아직 처리하지 않은 건(미검토·검토중)만 돌며, 신뢰도·과태료가 큰 건을 먼저 들르도록 서버가 순서를 정한다.
let routeTimer = null;
let routeSeq = 0;

function scheduleRoute() {
  clearTimeout(routeTimer);
  routeTimer = setTimeout(updateRoute, 250);
}

function routePoints() {
  const maxFine = Math.max(1, ...cases.map((c) => c.fineAmount || 0));
  return filteredCases()
    .filter((c) => c.status === '미검토' || c.status === '검토중')
    .map((c) => ({
      id: c.id,
      x: c.mapX,
      y: c.mapY,
      priority: Math.round((0.5 * (c.confidence / 100) + 0.5 * ((c.fineAmount || 0) / maxFine)) * 100) / 100,
    }));
}

// 서버가 없을 때 쓰는 같은 방식(최근접 이웃)의 간단한 계산
function localRoute(start, pts) {
  const rest = pts.slice();
  const path = [{ id: 'START', ...start }];
  while (rest.length) {
    const cur = path[path.length - 1];
    let bi = 0;
    rest.forEach((p, i) => {
      if (Math.hypot(p.x - cur.x, p.y - cur.y) < Math.hypot(rest[bi].x - cur.x, rest[bi].y - cur.y)) bi = i;
    });
    path.push(rest.splice(bi, 1)[0]);
  }
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return { points: path, order: path.slice(1).map((p) => p.id), length: Math.round(len * 10) / 10 };
}

async function updateRoute() {
  const seq = ++routeSeq;
  const pts = routePoints();
  const line = document.getElementById('route-line');
  const info = document.getElementById('route-info');
  if (!pts.length) {
    line.setAttribute('points', `${ROUTE_START.x},${ROUTE_START.y}`);
    info.textContent = '--- 남은 단속 대상 없음';
    return;
  }
  const r = await api('route', { start: ROUTE_START, points: pts });
  if (seq !== routeSeq) return; // 더 최신 요청이 있으면 무시
  const route = r.ok ? r.data : localRoute(ROUTE_START, pts);
  line.setAttribute('points', route.points.map((p) => `${p.x},${p.y}`).join(' '));
  const saved = r.ok && route.greedyLength - route.length >= route.greedyLength * 0.01 ? ` · 단순 순서 대비 ${Math.round((1 - route.length / route.greedyLength) * 100)}% 단축` : '';
  info.textContent = `--- 최적 단속 동선 ${route.order.length}곳 (${r.ok ? '서버 계산' : '브라우저 계산'}${saved})`;
}
