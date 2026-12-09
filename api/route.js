// POST /api/route { start:{x,y}, points:[{id,x,y,priority}] } — 단속반 이동 순서 최적화.
import { allow, handler, readJson, send } from './_lib/http.js';
import { optimizeRoute } from './_lib/route.js';

export default handler(async (req, res) => {
  if (!allow(req, res, ['POST'])) return;
  const { start, points } = await readJson(req);
  if (!Array.isArray(points)) return send(res, 400, { error: 'points 배열이 필요합니다' });
  const s = start && Number.isFinite(start.x) ? { id: 'START', x: start.x, y: start.y } : { id: 'START', x: 42, y: 52 };
  const clean = points.slice(0, 60).map((p) => ({
    id: String(p.id),
    x: Number(p.x),
    y: Number(p.y),
    priority: Math.max(0, Math.min(1, Number(p.priority) || 0)),
  }));
  const r = optimizeRoute(s, clean);
  send(res, 200, { ...r, method: '최근접 이웃 + 2-opt 개선(우선순위 가중)' });
});
