/* Page d'admin « Stats d'une vidéo » : évaluer une promotion YouTube (avant / pendant / après).
   Données : YouTube Analytics (connexion Google déjà utilisée pour les abonnés exacts) + API YouTube pour retrouver la vidéo.
   Le coût de la campagne ne vient pas de YouTube : il se saisit dans la page (Google Ads le donne). */
import { getJSON } from "./db.js";
import { googleToken } from "./platforms.js";

const ANALYTICS = "https://youtubeanalytics.googleapis.com/v2/reports";
const day = (d) => d.toISOString().slice(0, 10);
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Retrouve une vidéo de la chaîne : lien, identifiant (11 caractères) ou morceau du titre
export async function findVideo(env, query) {
  const key = `key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`;
  const q = String(query || "").trim();
  const m = q.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(q) ? [q, q] : null);
  const fetchVideos = async (ids) => {
    const v = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids}&${key}`);
    return v.items || [];
  };
  let item = null;
  if (m) item = (await fetchVideos(m[1]))[0];
  else {
    const channel = env.YOUTUBE_CHANNEL.trim();
    const pl = `UULF${channel.slice(2)}`; // vidéos longues de la chaîne
    const wanted = norm(q);
    let page = "";
    for (let i = 0; i < 8 && !item; i++) {
      const d = await getJSON(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${pl}&${key}${page}`);
      const hit = (d.items || []).find((x) => norm(x.snippet.title).includes(wanted));
      if (hit) item = (await fetchVideos(hit.snippet.resourceId.videoId))[0];
      if (!d.nextPageToken) break;
      page = `&pageToken=${d.nextPageToken}`;
    }
  }
  if (!item) return null;
  return {
    id: item.id,
    title: item.snippet.title,
    published: item.snippet.publishedAt.slice(0, 10),
    thumb: item.snippet.thumbnails?.medium?.url || "",
    publicViews: Number(item.statistics?.viewCount ?? 0),
    likes: Number(item.statistics?.likeCount ?? 0),
    comments: Number(item.statistics?.commentCount ?? 0),
  };
}

async function report(token, channel, params) {
  const q = new URLSearchParams({ ids: `channel==${channel}`, ...params });
  return getJSON(`${ANALYTICS}?${q}`, { headers: { Authorization: `Bearer ${token}` } });
}

// Tout ce qu'il faut pour une vidéo. Chaque requête est isolée : si l'une échoue, le reste s'affiche et l'erreur est listée.
export async function fetchVideoData(env, video) {
  const token = await googleToken(env);
  if (!token) return { needsAuth: true };
  const channel = env.YOUTUBE_CHANNEL.trim();
  const base = { startDate: video.published, endDate: day(new Date()), filters: `video==${video.id}` };
  const errors = [];
  const run = async (label, params, from = base) => {
    try { return await report(token, channel, { ...from, ...params }); }
    catch (err) { errors.push(`${label} : ${err.message}`); return null; }
  };
  const [totals, sources, days, channelRef] = await Promise.all([
    run("totaux", { metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares" }),
    run("sources de trafic", { metrics: "views,estimatedMinutesWatched", dimensions: "insightTrafficSourceType", sort: "-views" }),
    run("jour par jour", { metrics: "views,estimatedMinutesWatched,subscribersGained", dimensions: "day", sort: "day" }),
    // Repère : toute la chaîne sur 90 jours (abonnés gagnés pour 1000 vues, tous contenus confondus)
    run("repère chaîne", { metrics: "views,subscribersGained" }, { startDate: day(new Date(Date.now() - 90 * 86400000)), endDate: day(new Date()) }),
  ]);
  return { totals: totals?.rows?.[0] ?? null, sources: sources?.rows ?? null, days: days?.rows ?? null, channelRef: channelRef?.rows?.[0] ?? null, errors };
}

const round = (n, d = 1) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);

// Calculs (purs, testables) : totaux, part de pub, avant / pendant la pub, coûts
export function summarize(data, { adStart, spend } = {}) {
  const t = data.totals;
  const [views, minutes, avgDur, avgPct, gained, lost, likes, comments, shares] = t ?? [];
  const sources = (data.sources || []).map(([type, v, min]) => ({ type, views: v, hours: min / 60 }));
  const totalSrc = sources.reduce((s, x) => s + x.views, 0) || views || 0;
  const ads = sources.find((x) => x.type === "ADVERTISING");
  const adViews = ads?.views ?? 0;
  const days = (data.days || []).map(([d, v, min, g]) => ({ day: d, views: v, hours: min / 60, subs: g }));

  const out = {
    views, hours: round(minutes / 60), avgDuration: avgDur, avgPercent: round(avgPct), subsGained: gained, subsLost: lost, likes, comments, shares,
    subsPer1000: views ? round((gained / views) * 1000, 2) : null,
    adViews, adShare: totalSrc ? round((adViews / totalSrc) * 100) : null,
    organicViews: views != null ? views - adViews : null,
    sources: sources.map((s) => ({ ...s, share: totalSrc ? round((s.views / totalSrc) * 100) : null, hours: round(s.hours) })),
    days,
    channelSubsPer1000: data.channelRef && data.channelRef[0] ? round((data.channelRef[1] / data.channelRef[0]) * 1000, 2) : null,
  };

  if (adStart && days.length) {
    const before = days.filter((d) => d.day < adStart), during = days.filter((d) => d.day >= adStart);
    const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
    const last7 = before.slice(-7);
    const baseViewsDay = last7.length ? sum(last7, "views") / last7.length : 0;
    const baseSubsDay = last7.length ? sum(last7, "subs") / last7.length : 0;
    const n = during.length;
    out.period = {
      start: adStart, days: n,
      beforeViewsPerDay: round(baseViewsDay), beforeSubsPerDay: round(baseSubsDay, 2),
      views: sum(during, "views"), hours: round(sum(during, "hours")), subs: sum(during, "subs"),
      extraViews: Math.max(0, Math.round(sum(during, "views") - baseViewsDay * n)),
      extraSubs: Math.max(0, round(sum(during, "subs") - baseSubsDay * n, 1)),
    };
  }
  if (spend > 0) {
    const p = out.period;
    out.costs = {
      spend,
      per1000AdViews: adViews ? round((spend / adViews) * 1000, 2) : null,
      perAdView: adViews ? round(spend / adViews, 4) : null,
      perHourWatched: out.period?.hours ? round(spend / out.period.hours, 2) : null,
      perSub: p?.subs ? round(spend / p.subs, 2) : null,
      perExtraSub: p?.extraSubs ? round(spend / p.extraSubs, 2) : null,
    };
  }
  return out;
}

// Résumé en texte brut, à copier-coller dans la conversation
export function textSummary(video, s) {
  const f = (n) => (n == null ? "?" : Number(n).toLocaleString("fr-FR"));
  const L = [`Vidéo : ${video.title} (${video.id}), publiée le ${video.published}`,
    `Vues ${f(s.views)} · heures ${f(s.hours)} · durée moyenne ${f(s.avgDuration)} s · % regardé ${f(s.avgPercent)}`,
    `Abonnés gagnés ${f(s.subsGained)} (perdus ${f(s.subsLost)}) · pour 1000 vues : ${f(s.subsPer1000)} (chaîne, 90 j : ${f(s.channelSubsPer1000)})`,
    `Vues de publicité ${f(s.adViews)} (${f(s.adShare)} %) · vues naturelles ${f(s.organicViews)}`,
    `Sources : ${s.sources.map((x) => `${x.type} ${f(x.views)} (${f(x.share)} %)`).join(", ")}`];
  if (s.period) L.push(`Depuis le ${s.period.start} (${s.period.days} j) : ${f(s.period.views)} vues, ${f(s.period.subs)} abonnés ; avant : ${f(s.period.beforeViewsPerDay)} vues/j, ${f(s.period.beforeSubsPerDay)} abonnés/j ; en plus : ${f(s.period.extraViews)} vues, ${f(s.period.extraSubs)} abonnés`);
  if (s.costs) L.push(`Dépense ${f(s.costs.spend)} € · ${f(s.costs.per1000AdViews)} €/1000 vues pub · ${f(s.costs.perSub)} €/abonné · ${f(s.costs.perExtraSub)} €/abonné en plus · ${f(s.costs.perHourWatched)} €/heure regardée`);
  return L.join("\n");
}
