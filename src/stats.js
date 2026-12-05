import { now, kvList, series, aggregates } from "./db.js";

// [durée affichée, taille d'un point du graphique] en secondes
const RANGES = {
  "24h": [86400, 900],
  "7d": [7 * 86400, 3600],
  "30d": [30 * 86400, 6 * 3600],
  "90d": [90 * 86400, 86400],
  "1y": [365 * 86400, 86400],
  all: [50 * 365 * 86400, 7 * 86400],
};

export async function getStats(rangeKey) {
  const range = RANGES[rangeKey] ? rangeKey : "30d";
  const [span, bucket] = RANGES[range];
  const since = now() - span;

  const [statuses, rows, aggs] = await Promise.all([kvList("status:"), series(since, bucket), aggregates(since)]);

  const platforms = {};
  const blank = () => ({ ok: true, info: {}, metrics: {}, series: {}, agg: {} });
  for (const { k, v: s } of statuses) {
    // Les messages d'erreur détaillés restent dans /admin, pas sur la page publique
    platforms[k.slice(7)] = { ...blank(), ok: s.ok, ts: s.ts ?? null, info: s.info ?? {}, metrics: s.metrics ?? {}, posts: s.posts ?? [], top: s.top ?? null };
  }
  for (const r of rows) {
    const p = (platforms[r.platform] ??= blank());
    (p.series[r.metric] ??= []).push([r.t, r.v]);
  }
  for (const a of aggs) {
    (platforms[a.platform] ??= blank()).agg[a.metric] = { avg: a.avg, max: a.max };
  }
  for (const p of Object.values(platforms)) {
    const s = p.series.followers;
    if (s && s.length > 1) {
      const first = s[0][1];
      const last = p.metrics.followers ?? s.at(-1)[1];
      p.growth = { abs: last - first, pct: first ? ((last - first) / first) * 100 : null, since: s[0][0] };
    }
  }
  return { range, generated: now(), platforms };
}
