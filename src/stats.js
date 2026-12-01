import { now } from "./db.js";

// [durée affichée, taille d'un point du graphique] en secondes
const RANGES = {
  "24h": [86400, 900],
  "7d": [7 * 86400, 3600],
  "30d": [30 * 86400, 6 * 3600],
  "90d": [90 * 86400, 86400],
  "1y": [365 * 86400, 86400],
  all: [50 * 365 * 86400, 7 * 86400],
};

export async function getStats(env, rangeKey) {
  const range = RANGES[rangeKey] ? rangeKey : "30d";
  const [span, bucket] = RANGES[range];
  const since = now() - span;

  const [statuses, rows] = await Promise.all([
    env.DB.prepare("SELECT k, v FROM kv WHERE k LIKE 'status:%'").all(),
    env.DB.prepare(
      `SELECT platform, metric, (ts / ?1) * ?1 AS t, MAX(value) AS v
       FROM snapshots WHERE ts >= ?2
       GROUP BY platform, metric, t ORDER BY t`
    ).bind(bucket, since).all(),
  ]);

  const platforms = {};
  for (const r of statuses.results) {
    const s = JSON.parse(r.v);
    // Les messages d'erreur détaillés restent dans /admin, pas sur la page publique
    platforms[r.k.slice(7)] = { ok: s.ok, ts: s.ts ?? null, info: s.info ?? {}, metrics: s.metrics ?? {}, series: {} };
  }
  for (const r of rows.results) {
    const p = (platforms[r.platform] ??= { ok: true, info: {}, metrics: {}, series: {} });
    (p.series[r.metric] ??= []).push([r.t, r.v]);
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
