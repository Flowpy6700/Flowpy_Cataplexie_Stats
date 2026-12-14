import { now, kvList, kvGet, series, aggregates } from "./db.js";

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
    platforms[k.slice(7)] = { ...blank(), ok: s.ok, ts: s.ts ?? null, info: s.info ?? {}, metrics: s.metrics ?? {}, posts: s.posts ?? [], top: s.top ?? null, geo: s.geo ?? null };
  }
  for (const r of rows) {
    const p = (platforms[r.platform] ??= blank());
    (p.series[r.metric] ??= []).push([r.t, r.v]);
  }
  for (const a of aggs) {
    (platforms[a.platform] ??= blank()).agg[a.metric] = { avg: a.avg, min: a.min, max: a.max, since: a.first > since + 2 * 86400 ? a.first : null };
  }
  // Au-delà de 24 h, la courbe des abonnés vient de l'historique de chaque plateforme quand il existe
  // (YouTube Analytics, dates de follow Twitch, arrivées Discord, 30 derniers jours Instagram) :
  // les relevés du site ne remontent qu'à sa mise en ligne. TikTok n'a pas d'historique : relevés du site.
  const hasHistory = {};
  if (range !== "24h") {
    for (const name of ["youtube", "twitch", "instagram", "discord"]) {
      const p = platforms[name];
      const hist = p ? (await kvGet(`cache:${name}_history`))?.data : null;
      if (!hist?.length) continue;
      hasHistory[name] = true;
      const step = Math.max(1, Math.round(bucket / 86400)); // 1 point par jour, ou par semaine pour « tout »
      const pts = hist.filter(([t]) => t >= since).filter((_, i, a) => i % step === 0 || i === a.length - 1);
      // On termine la courbe sur le dernier relevé (YouTube : seulement s'il est exact, l'arrondi public fausserait la fin)
      if (p.metrics.followers != null && (name !== "youtube" || p.info.exact)) pts.push([now(), p.metrics.followers]);
      if (pts.length > 1) p.series.followers = pts;
    }
  }

  // Discord : messages envoyés sur la période, d'après l'historique jour par jour (cf. discordMessages)
  if (platforms.discord) {
    const msgs = await kvGet("cache:discord_messages");
    if (msgs?.ts) {
      const from = new Date(since * 1000).toISOString().slice(0, 10);
      const days = Object.entries(msgs.days || {});
      platforms.discord.period = {
        messages: days.filter(([d]) => range === "all" || d >= from).reduce((s, [, n]) => s + n, 0),
        first_day: days.length ? days.map(([d]) => d).sort()[0] : null,
      };
    }
  }

  const FULL_HISTORY =["youtube", "twitch", "discord"]; // historique depuis la création du compte
  for (const [name, p] of Object.entries(platforms)) {
    const s = p.series.followers;
    // Un seul point (relevés trop récents pour la taille des intervalles) : on termine sur le dernier relevé
    if (s?.length === 1 && p.metrics.followers != null && now() - s[0][0] > 600) s.push([now(), p.metrics.followers]);
    if (s && s.length > 1) {
      const first = s[0][1];
      const last = p.metrics.followers ?? s.at(-1)[1];
      p.growth = {
        abs: last - first,
        // Sur « tout », le pourcentage depuis le 1er abonné n'a pas de sens (+39 700 %)
        pct: first && range !== "all" ? ((last - first) / first) * 100 : null,
        since: s[0][0],
        // La courbe commence après le début de la période : la page dira « depuis le … »
        partial: range === "all" ? !(FULL_HISTORY.includes(name) && hasHistory[name]) : s[0][0] > since + 2 * 86400,
      };
    }
  }
  return { range, generated: now(), platforms };
}
