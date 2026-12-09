// 단속 동선 최적화 — 출발지에서 가장 가까운 지점부터 고르고(nearest neighbor), 2-opt 로 꼬인 구간을 편다.
// 우선순위가 높은 건(탐지 신뢰도·과태료가 큰 건)은 거리를 짧게 보정해 먼저 방문하게 한다.

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function cost(a, b) {
  // priority 0~1 → 거리 최대 30% 단축 효과
  return dist(a, b) * (1 - 0.3 * (b.priority || 0));
}

function length(path) {
  let s = 0;
  for (let i = 1; i < path.length; i++) s += dist(path[i - 1], path[i]);
  return s;
}

export function optimizeRoute(start, points) {
  const rest = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).map((p) => ({ ...p }));
  const path = [start];
  while (rest.length) {
    const cur = path[path.length - 1];
    let bi = 0;
    for (let i = 1; i < rest.length; i++) if (cost(cur, rest[i]) < cost(cur, rest[bi])) bi = i;
    path.push(rest.splice(bi, 1)[0]);
  }
  const greedy = length(path);
  // 2-opt (출발지는 고정)
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    for (let i = 1; i < path.length - 2; i++) {
      for (let j = i + 1; j < path.length - 1; j++) {
        const d0 = dist(path[i - 1], path[i]) + dist(path[j], path[j + 1]);
        const d1 = dist(path[i - 1], path[j]) + dist(path[i], path[j + 1]);
        if (d1 + 1e-9 < d0) {
          path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  const total = length(path);
  return {
    order: path.slice(1).map((p) => p.id),
    points: path.map((p) => ({ id: p.id, x: p.x, y: p.y })),
    length: Math.round(total * 10) / 10,
    greedyLength: Math.round(greedy * 10) / 10,
  };
}
