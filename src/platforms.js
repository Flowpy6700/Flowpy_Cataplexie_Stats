import { now, kvGet, kvSet, getJSON, insertSnapshots, discordActivity } from "./db.js";

/* ---------- Twitch : token d'application (client credentials), renouvelé tout seul ---------- */
async function twitchToken(env) {
  const t = await kvGet("token:twitch");
  if (t && t.expires_at > now() + 3600) return t.access_token;
  const d = await getJSON("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID,
      client_secret: env.TWITCH_CLIENT_SECRET,
      grant_type: "client_credentials",
    }),
  });
  await kvSet("token:twitch", { access_token: d.access_token, expires_at: now() + d.expires_in });
  return d.access_token;
}

async function helix(env, path) {
  const token = await twitchToken(env);
  return getJSON(`https://api.twitch.tv/helix/${path}`, {
    headers: { "Client-Id": env.TWITCH_CLIENT_ID, Authorization: `Bearer ${token}` },
  });
}

/* ---------- Twitch : token utilisateur (connexion depuis l'admin), pour lire la liste des followers ---------- */
export async function twitchUserTokenRequest(env, params) {
  const d = await getJSON("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, ...params }),
  });
  if (!d.access_token) throw new Error("Twitch n'a pas renvoyé de token");
  await kvSet("token:twitch_user", { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: now() + (d.expires_in || 3600) });
  return d.access_token;
}

async function twitchUserToken(env) {
  const t = await kvGet("token:twitch_user");
  if (!t) return null;
  if (t.expires_at > now() + 300) return t.access_token;
  return twitchUserTokenRequest(env, { grant_type: "refresh_token", refresh_token: t.refresh_token });
}

/* Courbe Twitch : date de follow de chaque follower actuel, cumulée jour par jour (cache 6 h).
   Les personnes qui se sont désabonnées n'y figurent plus : la courbe peut être un peu sous la réalité passée. */
async function twitchHistory(env, userId) {
  const cached = await kvGet("cache:twitch_history");
  if (cached && now() - cached.ts < 6 * 3600) return cached.data;
  const token = await twitchUserToken(env);
  if (!token) return null;
  const dates = [];
  let after = "";
  for (let i = 0; i < 200; i++) { // 20 000 followers au maximum
    const d = await getJSON(`https://api.twitch.tv/helix/channels/followers?broadcaster_id=${userId}&first=100${after ? `&after=${after}` : ""}`, {
      headers: { "Client-Id": env.TWITCH_CLIENT_ID, Authorization: `Bearer ${token}` },
    });
    dates.push(...(d.data ?? []).map((x) => Date.parse(x.followed_at) / 1000));
    after = d.pagination?.cursor;
    if (!after) break;
  }
  const data = cumulative(dates);
  await kvSet("cache:twitch_history", { ts: now(), data });
  return data;
}

// Liste de dates (secondes) → [[midi UTC de chaque jour, total cumulé], …], un point par jour
function cumulative(dates) {
  const perDay = new Map();
  for (const t of dates) {
    if (!Number.isFinite(t)) continue;
    const day = Math.floor(t / 86400) * 86400 + 43200;
    perDay.set(day, (perDay.get(day) || 0) + 1);
  }
  const days = [...perDay.keys()].sort((a, b) => a - b);
  if (!days.length) return [];
  const out = [];
  let total = 0;
  // Jusqu'à aujourd'hui, même sans nouvel arrivant ces derniers jours : un point par jour, sans trou
  const end = Math.max(days.at(-1), Math.floor(now() / 86400) * 86400 + 43200);
  for (let d = days[0]; d <= end; d += 86400) {
    total += perDay.get(d) || 0;
    out.push([d, total]);
  }
  return out;
}

async function twitchUser(env) {
  const u = (await helix(env, `users?login=${encodeURIComponent(env.TWITCH_LOGIN)}`)).data?.[0];
  if (!u) throw new Error(`Compte Twitch « ${env.TWITCH_LOGIN} » introuvable : vérifie TWITCH_LOGIN`);
  await kvSet("twitch:user_id", u.id);
  return u;
}

export async function twitchLive(env) {
  if (!PLATFORMS.twitch.enabled(env)) return { enabled: false };
  const cached = await kvGet("cache:twitch_live");
  if (cached && now() - cached.ts < 60) return cached.data;
  const id = (await kvGet("twitch:user_id")) || (await twitchUser(env)).id;
  const s = (await helix(env, `streams?user_id=${id}`)).data?.[0];
  const data = {
    enabled: true,
    live: Boolean(s),
    viewers: s?.viewer_count ?? 0,
    title: s?.title ?? "",
    game: s?.game_name ?? "",
    started_at: s?.started_at ?? null,
  };
  await kvSet("cache:twitch_live", { ts: now(), data });
  return data;
}

/* ---------- TikTok : connexion OAuth une fois, puis renouvellement automatique ---------- */
export async function tiktokTokenRequest(env, params) {
  const d = await getJSON("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: env.TIKTOK_CLIENT_KEY,
      client_secret: env.TIKTOK_CLIENT_SECRET,
      ...params,
    }),
  });
  if (d.error) throw new Error(`TikTok : ${d.error_description || d.error}`);
  await kvSet("token:tiktok", {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: now() + d.expires_in,
    refresh_expires_at: now() + d.refresh_expires_in,
  });
  return d;
}

async function tiktokToken(env) {
  const t = await kvGet("token:tiktok");
  if (!t) throw new Error("TikTok pas encore connecté : ouvre /admin?key=… et clique sur « Connecter TikTok »");
  if (t.expires_at > now() + 600) return t.access_token;
  if (t.refresh_expires_at < now()) throw new Error("Connexion TikTok expirée : reconnecte TikTok depuis /admin");
  return (await tiktokTokenRequest(env, { grant_type: "refresh_token", refresh_token: t.refresh_token })).access_token;
}

/* ---------- YouTube Analytics : connexion Google une fois, pour le nombre exact d'abonnés ---------- */
export async function googleTokenRequest(env, params) {
  const d = await getJSON("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  const prev = (await kvGet("token:youtube")) || {};
  // Google ne renvoie le refresh_token qu'à la première connexion : on garde l'ancien sinon
  await kvSet("token:youtube", { access_token: d.access_token, refresh_token: d.refresh_token || prev.refresh_token, expires_at: now() + d.expires_in });
  return d;
}

export async function googleToken(env) {
  const t = await kvGet("token:youtube");
  if (!t?.refresh_token) return null;
  if (t.expires_at > now() + 300) return t.access_token;
  return (await googleTokenRequest(env, { grant_type: "refresh_token", refresh_token: t.refresh_token })).access_token;
}

// L'API publique arrondit les abonnés à 3 chiffres (1 243 → 1 240). YouTube Analytics donne les abonnés
// gagnés et perdus depuis la création : leur différence est le chiffre exact, avec environ 2 jours de retard.
// On ne la garde que si elle tombe dans la fourchette de l'arrondi public, sinon on reste sur l'arrondi.
async function exactSubscribers(env, channelId, created, rounded) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || rounded == null) return null;
  const token = await googleToken(env);
  if (!token) return null;
  const q = new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: created.slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    metrics: "subscribersGained,subscribersLost",
  });
  const d = await getJSON(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  const [gained, lost] = d.rows?.[0] ?? [];
  if (gained == null) return null;
  const exact = gained - lost;
  const step = rounded >= 1000 ? 10 ** (String(rounded).length - 3) : 1;
  return exact >= rounded && exact < rounded + step ? exact : null;
}

// Historique réel des abonnés, jour par jour, depuis la création de la chaîne : cumul des abonnés gagnés
// moins perdus (YouTube Analytics). Le site ne relève les abonnés que depuis sa mise en ligne : sans ça,
// la courbe ne couvrirait que quelques jours. Mis en cache 6 h (une requête Analytics par relevé suffit largement).
async function youtubeHistory(env, channelId, created) {
  const cached = await kvGet("cache:youtube_history");
  if (cached && now() - cached.ts < 6 * 3600) return cached.data;
  const token = await googleToken(env);
  if (!token) return null;
  const q = new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: created.slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    metrics: "subscribersGained,subscribersLost",
    dimensions: "day",
    sort: "day",
  });
  const d = await getJSON(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  let total = 0;
  const data = (d.rows || []).map(([day, gained, lost]) => {
    total += gained - lost;
    return [Math.floor(Date.parse(day + "T12:00:00Z") / 1000), total];
  });
  await kvSet("cache:youtube_history", { ts: now(), data });
  return data;
}

// Pays des spectateurs : part des vues des 12 derniers mois par pays (YouTube Analytics), les 5 premiers. Mis en cache 24 h.
async function youtubeGeo(env, channelId) {
  const cached = await kvGet("cache:youtube_geo");
  if (cached && now() - cached.ts < 86400) return cached.data;
  const token = await googleToken(env);
  if (!token) return null;
  const q = new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    metrics: "views",
    dimensions: "country",
    sort: "-views",
    maxResults: "200",
  });
  const d = await getJSON(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  const rows = d.rows || [];
  const total = rows.reduce((s, r) => s + r[1], 0);
  const data = total ? rows.slice(0, 5).map(([c, v]) => [c, Math.round((v / total) * 1000) / 10]) : null;
  if (data) await kvSet("cache:youtube_geo", { ts: now(), data });
  return data;
}

/* Courbe Instagram : nouveaux abonnés par jour sur les 30 derniers jours (seule période que l'API donne),
   retirés un à un du total actuel pour remonter le temps. Demande l'autorisation instagram_business_manage_insights. */
async function instagramHistory(token, current) {
  const cached = await kvGet("cache:instagram_history");
  if (cached && now() - cached.ts < 6 * 3600) return cached.data;
  const until = Math.floor(Date.now() / 1000 / 86400) * 86400;
  const d = await getJSON(
    `https://graph.instagram.com/me/insights?metric=follower_count&period=day&since=${until - 29 * 86400}&until=${until}&access_token=${encodeURIComponent(token)}`
  );
  const vals = (d.data?.[0]?.values ?? []).map((v) => [Math.floor(Date.parse(v.end_time) / 1000 / 86400) * 86400 - 43200, v.value || 0]).sort((a, b) => a[0] - b[0]);
  let total = current;
  const data = [];
  for (let i = vals.length - 1; i >= 0; i--) {
    data.unshift([vals[i][0], total]);
    total -= vals[i][1];
  }
  if (vals.length) data.unshift([vals[0][0] - 86400, total]);
  await kvSet("cache:instagram_history", { ts: now(), data });
  return data;
}

/* Courbe Discord : date d'arrivée de chaque membre actuel, cumulée jour par jour (cache 6 h).
   Demande l'intent « Server Members » du bot. Les membres partis n'y figurent plus. */
async function discordHistory(base, opts) {
  const cached = await kvGet("cache:discord_history");
  if (cached && now() - cached.ts < 6 * 3600) return cached.data;
  const dates = [];
  let after = "0";
  for (let i = 0; i < 50; i++) { // 50 000 membres au maximum
    const page = await getJSON(`${base}/members?limit=1000&after=${after}`, opts);
    dates.push(...page.map((m) => Date.parse(m.joined_at) / 1000));
    if (page.length < 1000) break;
    after = page.at(-1).user.id;
  }
  const data = cumulative(dates);
  await kvSet("cache:discord_history", { ts: now(), data });
  return data;
}

/* Messages Discord par jour, pour que chaque période (7 j, 30 j…) ait son vrai total.
   Chaque message porte sa date : on parcourt l'historique de chaque salon et fil une fois, puis seulement
   les nouveaux messages (au plus une fois par heure). Les messages des bots ne comptent pas.
   Résultat dans mediakit_kv : cache:discord_messages = { ts, days: { "2026-12-14": 42, … }, chans: { id: dernierId } } */
let discordMessagesRunning = false;

async function discordGet(url, opts) {
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, opts);
    if (res.status === 429) { // limite de Discord : on attend le délai demandé
      const wait = Number((await res.json().catch(() => ({}))).retry_after ?? 1);
      await new Promise((r) => setTimeout(r, Math.min(30, wait) * 1000 + 100));
      continue;
    }
    if (res.status === 403 || res.status === 404) return null; // salon que le bot ne peut pas lire
    if (!res.ok) throw new Error(`discord.com a répondu ${res.status}`);
    return res.json();
  }
  throw new Error("discord.com : trop de limites de débit");
}

async function discordMessages(base, guildId, opts) {
  const cache = (await kvGet("cache:discord_messages")) || { ts: 0, days: {}, chans: {}, done: {} };
  cache.done ??= {};
  if (now() - cache.ts < 3600) return cache;
  const api = "https://discord.com/api/v10";
  const channels = (await discordGet(`${base}/channels`, opts)) || [];
  const readable = channels.filter((c) => [0, 2, 5, 13].includes(c.type)); // texte, annonces, et le chat des vocaux
  const threads = ((await discordGet(`${base}/threads/active`, opts))?.threads) || [];
  // Fils archivés (salons texte, annonces, forums, médias) : lus une seule fois, puis ignorés
  for (const c of channels.filter((c) => [0, 5, 15, 16].includes(c.type))) {
    let before = "";
    for (let i = 0; i < 20; i++) {
      const page = await discordGet(`${api}/channels/${c.id}/threads/archived/public?limit=100${before ? `&before=${encodeURIComponent(before)}` : ""}`, opts);
      if (!page?.threads?.length) break;
      threads.push(...page.threads.filter((t) => !cache.done[t.id]));
      if (!page.has_more) break;
      before = page.threads.at(-1).thread_metadata?.archive_timestamp;
    }
  }
  for (const ch of [...readable, ...threads]) {
    let after = cache.chans[ch.id] || "0";
    for (let i = 0; i < 2000; i++) { // 200 000 messages par salon au maximum
      const page = await discordGet(`${api}/channels/${ch.id}/messages?limit=100&after=${after}`, opts);
      if (!page?.length) break;
      for (const msg of page) {
        if (msg.author?.bot || msg.webhook_id) continue;
        const day = msg.timestamp.slice(0, 10);
        cache.days[day] = (cache.days[day] || 0) + 1;
      }
      after = page.reduce((m, x) => (BigInt(x.id) > BigInt(m) ? x.id : m), after);
      if (page.length < 100) break;
    }
    if (after !== "0") cache.chans[ch.id] = after;
    if (ch.thread_metadata?.archived) cache.done[ch.id] = 1;
  }
  cache.ts = now();
  await kvSet("cache:discord_messages", cache);
  return cache;
}

/* ---------- Top 10 TikTok et Instagram, recalculés une fois par jour ----------
   TikTok : toutes les vidéos (20 par page), classées par vues.
   Instagram : toutes les publications (100 par page), classées par j'aime (l'API ne donne pas les vues sans
   une requête par publication), séparées en posts et Reels. */
const tiktokPost = (x) => ({
  id: x.id, url: x.share_url, thumb: x.cover_image_url, title: x.title || "", vertical: true,
  date: x.create_time ? new Date(x.create_time * 1000).toISOString() : null,
  views: x.view_count ?? null, likes: x.like_count ?? null, comments: x.comment_count ?? null,
});

async function tiktokTop(token) {
  const cached = await kvGet("cache:tiktok_top2");
  if (cached && now() - cached.ts < 86400) return cached.data;
  const all = [];
  let cursor = null;
  for (let i = 0; i < 50; i++) { // 1 000 vidéos au maximum
    const v = await getJSON(
      "https://open.tiktokapis.com/v2/video/list/?fields=id,title,cover_image_url,share_url,view_count,like_count,comment_count,create_time",
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(cursor ? { max_count: 20, cursor } : { max_count: 20 }) }
    );
    all.push(...(v.data?.videos ?? []).map(tiktokPost));
    if (!v.data?.has_more) break;
    cursor = v.data.cursor;
  }
  const data = { videos: all.sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 10) };
  await kvSet("cache:tiktok_top2", { ts: now(), data });
  return data;
}

const instagramPost = (x) => ({
  url: x.permalink, thumb: x.thumbnail_url || x.media_url, title: (x.caption || "").slice(0, 120),
  vertical: x.media_product_type === "REELS", photo: x.media_type !== "VIDEO", reel: x.media_product_type === "REELS", date: x.timestamp,
  views: null, likes: x.like_count ?? null, comments: x.comments_count ?? null,
  video: x.media_type === "VIDEO" ? x.media_url : undefined, // fichier vidéo : sert à l'aperçu au survol
});

async function instagramTop(token) {
  const cached = await kvGet("cache:instagram_top2");
  if (cached && now() - cached.ts < 86400) return cached.data;
  const all = [];
  let next = `https://graph.instagram.com/me/media?fields=media_type,media_product_type,thumbnail_url,media_url,permalink,like_count,comments_count,timestamp,caption&limit=100&access_token=${encodeURIComponent(token)}`;
  for (let i = 0; i < 20 && next; i++) { // 2 000 publications au maximum
    const m = await getJSON(next);
    all.push(...(m.data ?? []).map(instagramPost));
    next = m.paging?.next;
  }
  const best = (list) => list.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0)).slice(0, 10);
  const data = { posts: best(all.filter((x) => !x.reel)), reels: best(all.filter((x) => x.reel)) };
  await kvSet("cache:instagram_top2", { ts: now(), data });
  return data;
}

/* ---------- Instagram (API Instagram avec connexion Instagram) ---------- */
export async function instagramExchange(env, code, redirectUri) {
  const short = await getJSON("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.INSTAGRAM_CLIENT_ID,
      client_secret: env.INSTAGRAM_CLIENT_SECRET,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code,
    }),
  });
  const shortToken = short.access_token ?? short.data?.[0]?.access_token;
  if (!shortToken) throw new Error("Instagram n'a pas renvoyé de token");
  const long = await getJSON(
    `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(env.INSTAGRAM_CLIENT_SECRET)}&access_token=${encodeURIComponent(shortToken)}`
  );
  await kvSet("token:instagram", { access_token: long.access_token, expires_at: now() + long.expires_in, refreshed: now() });
}

async function instagramToken(env) {
  let t = await kvGet("token:instagram");
  if (!t) throw new Error("Instagram pas encore connecté : ouvre /admin?key=… et clique sur « Connecter Instagram »");
  // Le token dure 60 jours : on le renouvelle chaque semaine (il doit avoir au moins 24 h)
  if (now() - t.refreshed > 7 * 86400) {
    try {
      const d = await getJSON(
        `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(t.access_token)}`
      );
      t = { access_token: d.access_token, expires_at: now() + d.expires_in, refreshed: now() };
      await kvSet("token:instagram", t);
    } catch (err) {
      if (t.expires_at < now()) throw new Error("Connexion Instagram expirée : reconnecte Instagram depuis /admin");
    }
  }
  return t.access_token;
}

// Moyennes sur les dernières publications : vues, j'aime, commentaires, taux d'engagement
function averages(posts) {
  const avg = (k) => {
    const vals = posts.map((p) => p[k]).filter((v) => Number.isFinite(v));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const views = avg("views"), likes = avg("likes"), comments = avg("comments");
  return {
    avg_views: views,
    avg_likes: likes,
    avg_comments: comments,
    engagement: views && likes != null ? ((likes + (comments || 0)) / views) * 100 : null,
  };
}

/* ---------- YouTube : top 10 des vidéos et des Shorts les plus vus ----------
   Parcourt toutes les vidéos (listes UULF / UUSH, 50 par page) une fois par jour : ~1 unité de quota par page
   et par lot de statistiques, soit une trentaine d'unités par jour pour ~750 vidéos. */
// Vignettes : « high » et « standard » sont en 4:3 avec des bandes noires. Vidéos : maxres ou medium (16:9).
// Shorts : la vignette verticale oardefault, avec la 16:9 en secours si elle n'existe pas.
const ytPost = (x, short) => ({
  short, vertical: short,
  url: `https://www.youtube.com/${short ? "shorts/" : "watch?v="}${x.id}`,
  thumb: short ? `https://i.ytimg.com/vi/${x.id}/oardefault.jpg` : (x.snippet.thumbnails.maxres || x.snippet.thumbnails.medium || x.snippet.thumbnails.default).url,
  thumb2: short ? (x.snippet.thumbnails.maxres || x.snippet.thumbnails.medium || x.snippet.thumbnails.default).url : null,
  title: x.snippet.title,
  date: x.snippet.publishedAt,
  views: Number(x.statistics.viewCount ?? 0),
  likes: x.statistics.likeCount != null ? Number(x.statistics.likeCount) : null,
  comments: x.statistics.commentCount != null ? Number(x.statistics.commentCount) : null,
});

async function youtubeTop(channelId, key) {
  const cached = await kvGet("cache:youtube_top2");
  if (cached && cached.ts > now() - 86400) return cached.data;
  const base = channelId.slice(2);
  const top = async (prefix, short) => {
    const ids = [];
    let page = "";
    for (let i = 0; i < 30; i++) { // 1 500 vidéos au maximum
      let pl;
      try {
        pl = await getJSON(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${prefix}${base}&${key}${page ? `&pageToken=${page}` : ""}`);
      } catch { break; }
      ids.push(...pl.items.map((it) => it.contentDetails.videoId));
      if (!pl.nextPageToken) break;
      page = pl.nextPageToken;
    }
    const all = [];
    for (let i = 0; i < ids.length; i += 50) {
      const v = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids.slice(i, i + 50).join(",")}&${key}`);
      all.push(...v.items.map((x) => ytPost(x, short)));
    }
    return all.sort((a, b) => b.views - a.views).slice(0, 10);
  };
  const data = { videos: await top("UULF", false), shorts: await top("UUSH", true) };
  await kvSet("cache:youtube_top2", { ts: now(), data });
  return data;
}

/* ---------- Les 5 plateformes ----------
   Chaque collecteur renvoie { info, metrics }. "followers" est la métrique principale (abonnés / membres). */
export const PLATFORMS = {
  youtube: {
    enabled: (e) => e.YOUTUBE_API_KEY && e.YOUTUBE_CHANNEL,
    async collect(e) {
      const ch = e.YOUTUBE_CHANNEL.trim();
      const sel = ch.startsWith("@") ? `forHandle=${encodeURIComponent(ch)}` : `id=${encodeURIComponent(ch)}`;
      const key = `key=${encodeURIComponent(e.YOUTUBE_API_KEY)}`;
      const d = await getJSON(`https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet,contentDetails&${sel}&${key}`);
      const c = d.items?.[0];
      if (!c) throw new Error("Chaîne YouTube introuvable : vérifie YOUTUBE_CHANNEL");
      const s = c.statistics;
      const metrics = {
        followers: s.hiddenSubscriberCount ? null : Number(s.subscriberCount),
        views: Number(s.viewCount),
        videos: Number(s.videoCount),
      };
      // 10 dernières vidéos longues + 10 derniers Shorts (3 unités de quota par relevé) : vignettes + moyennes.
      // YouTube tient deux listes automatiques par chaîne : UULF… (vidéos longues) et UUSH… (Shorts).
      let posts = [];
      try {
        const base = c.id.slice(2);
        const list = async (prefix) => {
          try {
            const pl = await getJSON(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=10&playlistId=${prefix}${base}&${key}`);
            return pl.items.map((i) => i.contentDetails.videoId);
          } catch { return []; } // liste absente (aucun Short, par exemple)
        };
        let [longs, shorts] = await Promise.all([list("UULF"), list("UUSH")]);
        if (!longs.length && !shorts.length) longs = await list("UU"); // repli : toutes les vidéos mélangées
        const isShort = new Set(shorts);
        const ids = [...longs, ...shorts].join(",");
        const v = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids}&${key}`);
        posts = v.items.map((x) => ytPost(x, isShort.has(x.id)));
        // Moyennes sur les vidéos longues ; celles des Shorts à part (leurs vues n'ont pas la même échelle)
        const longPosts = posts.filter((x) => !x.short), shortPosts = posts.filter((x) => x.short);
        Object.assign(metrics, averages(longPosts.length ? longPosts : posts));
        if (shortPosts.length) {
          const s = averages(shortPosts);
          Object.assign(metrics, { shorts_avg_views: s.avg_views, shorts_avg_likes: s.avg_likes, shorts_engagement: s.engagement });
        }
      } catch (err) { console.error("youtube vidéos :", err.message); }
      let exact = null;
      try {
        exact = await exactSubscribers(e, c.id, c.snippet.publishedAt, metrics.followers);
        if (exact != null) metrics.followers = exact;
      } catch (err) { console.error("youtube analytics :", err.message); }
      try { await youtubeHistory(e, c.id, c.snippet.publishedAt); } catch (err) { console.error("youtube historique :", err.message); }
      let top = null;
      try { top = await youtubeTop(c.id, key); } catch (err) { console.error("youtube top :", err.message); }
      let geo = null;
      try { geo = await youtubeGeo(e, c.id); } catch (err) { console.error("youtube pays :", err.message); }
      return {
        top, geo,
        info: { name: c.snippet.title, handle: c.snippet.customUrl || "", url: `https://www.youtube.com/channel/${c.id}`, exact: exact != null },
        metrics,
        posts,
      };
    },
  },

  twitch: {
    enabled: (e) => e.TWITCH_CLIENT_ID && e.TWITCH_CLIENT_SECRET && e.TWITCH_LOGIN,
    async collect(e) {
      const u = await twitchUser(e);
      const f = await helix(e, `channels/followers?broadcaster_id=${u.id}`);
      const s = (await helix(e, `streams?user_id=${u.id}`)).data?.[0];
      const metrics = { followers: f.total, viewers: s ? s.viewer_count : 0 };
      try { await twitchHistory(e, u.id); } catch (err) { console.error("twitch historique :", err.message); }
      // Les 10 derniers lives (rediffusions uniquement, sans les extraits ni les uploads)
      let posts = [];
      try {
        const v = await helix(e, `videos?user_id=${u.id}&first=10&type=archive`);
        posts = v.data.map((x) => ({
          url: x.url,
          thumb: x.thumbnail_url ? x.thumbnail_url.replace("%{width}", "440").replace("%{height}", "248") : "",
          title: x.title,
          date: x.created_at,
          views: x.view_count,
          duration: x.duration,
        }));
        Object.assign(metrics, averages(posts));
      } catch (err) { console.error("twitch vidéos :", err.message); }
      return {
        info: { name: u.display_name, handle: `@${u.login}`, url: `https://www.twitch.tv/${u.login}` },
        metrics,
        posts,
      };
    },
  },

  tiktok: {
    enabled: (e) => e.TIKTOK_CLIENT_KEY && e.TIKTOK_CLIENT_SECRET,
    async collect(e) {
      const token = await tiktokToken(e);
      const d = await getJSON(
        "https://open.tiktokapis.com/v2/user/info/?fields=display_name,username,profile_deep_link,follower_count,likes_count,video_count",
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (d.error && d.error.code !== "ok") throw new Error(`TikTok : ${d.error.message || d.error.code}`);
      const u = d.data.user;
      const metrics = { followers: u.follower_count, likes: u.likes_count, videos: u.video_count };
      // Les 10 derniers TikTok (demande l'autorisation video.list)
      let posts = [];
      try {
        const v = await getJSON(
          "https://open.tiktokapis.com/v2/video/list/?fields=id,title,cover_image_url,share_url,view_count,like_count,comment_count,create_time",
          { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ max_count: 10 }) }
        );
        posts = (v.data?.videos ?? []).map((x) => ({
          id: x.id, url: x.share_url, thumb: x.cover_image_url, title: x.title || "", vertical: true,
          date: x.create_time ? new Date(x.create_time * 1000).toISOString() : null,
          views: x.view_count ?? null, likes: x.like_count ?? null, comments: x.comment_count ?? null,
        }));
        Object.assign(metrics, averages(posts));
      } catch (err) { console.error("tiktok vidéos :", err.message); }
      let top = null;
      try { top = await tiktokTop(token); } catch (err) { console.error("tiktok top :", err.message); }
      return {
        top,
        info: { name: u.display_name, handle: u.username ? `@${u.username}` : "", url: u.profile_deep_link || "" },
        metrics,
        posts,
      };
    },
  },

  instagram: {
    enabled: (e) => e.INSTAGRAM_CLIENT_ID && e.INSTAGRAM_CLIENT_SECRET,
    async collect(e) {
      const token = await instagramToken(e);
      const u = await getJSON(
        `https://graph.instagram.com/me?fields=username,name,followers_count,media_count&access_token=${encodeURIComponent(token)}`
      );
      const metrics = { followers: u.followers_count, posts: u.media_count };
      try { await instagramHistory(token, u.followers_count); } catch (err) { console.error("instagram historique :", err.message); }
      // Les 30 dernières publications, rangées en deux lignes : 10 posts (photos, carrousels) et 10 Reels
      let posts = [];
      try {
        // On remonte page par page jusqu'à avoir 10 posts (photos, carrousels) et 10 Reels :
        // les dernières publications peuvent être toutes des Reels
        const all = [];
        let next = `https://graph.instagram.com/me/media?fields=media_type,media_product_type,thumbnail_url,media_url,permalink,like_count,comments_count,timestamp,caption&limit=50&access_token=${encodeURIComponent(token)}`;
        for (let i = 0; i < 20 && next; i++) {
          const m = await getJSON(next);
          all.push(...(m.data ?? []).map(instagramPost));
          if (all.filter((x) => !x.reel).length >= 10 && all.filter((x) => x.reel).length >= 10) break;
          next = m.paging?.next;
        }
        posts = [...all.filter((x) => !x.reel).slice(0, 10), ...all.filter((x) => x.reel).slice(0, 10)];
        const avg = (k) => { const v = posts.map((x) => x[k]).filter((n) => n != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
        metrics.avg_likes = avg("likes");
        metrics.avg_comments = avg("comments");
        metrics.engagement = u.followers_count && metrics.avg_likes != null ? ((metrics.avg_likes + (metrics.avg_comments ?? 0)) / u.followers_count) * 100 : null;
        metrics.reels = posts.filter((x) => x.reel).length;
      } catch (err) { console.error("instagram publications :", err.message); }
      let top = null;
      try { top = await instagramTop(token); } catch (err) { console.error("instagram top :", err.message); }
      return {
        top,
        info: { name: u.name || u.username, handle: `@${u.username}`, url: `https://www.instagram.com/${u.username}` },
        metrics,
        posts,
      };
    },
  },

  discord: {
    enabled: (e) => e.DISCORD_TOKEN && e.DISCORD_GUILD_ID,
    async collect(e) {
      const base = `https://discord.com/api/v10/guilds/${encodeURIComponent(e.DISCORD_GUILD_ID)}`;
      const opts = { headers: { Authorization: `Bot ${e.DISCORD_TOKEN}`, "User-Agent": "DiscordBot (mediakit, 1.0)" } };
      const g = await getJSON(`${base}?with_counts=true`, opts);
      try { await discordHistory(base, opts); } catch (err) { console.error("discord historique :", err.message); }
      // Messages par jour : le premier passage lit tout l'historique (quelques minutes), donc on ne l'attend pas.
      // Un seul passage à la fois, sinon deux passages compteraient les mêmes messages.
      if (!discordMessagesRunning) {
        discordMessagesRunning = true;
        discordMessages(base, e.DISCORD_GUILD_ID, opts)
          .catch((err) => console.error("discord messages par jour :", err.message))
          .finally(() => { discordMessagesRunning = false; });
      }
      // Messages et heures en vocal : compteurs du bot AFK TV, dans la même base
      const act = await discordActivity(e.DISCORD_GUILD_ID);
      return {
        info: {
          name: g.name, handle: "", url: "",
          icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : "",
          boost_tier: g.premium_tier ?? 0,
          // La date de création est inscrite dans l'identifiant du serveur
          created: Number((BigInt(g.id) >> 22n) + 1420070400000n) / 1000,
        },
        metrics: {
          followers: g.approximate_member_count,
          online: g.approximate_presence_count,
          boosts: g.premium_subscription_count ?? null,
          messages: act?.messages ?? null,
          voice_hours: act?.voice_hours ?? null,
          active_30d: act?.active_30d ?? null,
        },
      };
    },
  },
};

/* Relève toutes les plateformes. Une plateforme en erreur n'empêche pas les autres. */
export async function collectAll(env) {
  const ts = now();
  const results = {};
  await Promise.all(
    Object.entries(PLATFORMS).map(async ([p, def]) => {
      if (!def.enabled(env)) return (results[p] = { skipped: true });
      try {
        const r = await def.collect(env);
        await insertSnapshots(p, r.metrics, ts);
        await kvSet(`status:${p}`, { ok: true, ts, info: r.info, metrics: r.metrics, posts: r.posts || [], top: r.top || null, geo: r.geo || null });
        results[p] = { ok: true, metrics: r.metrics };
      } catch (err) {
        const msg = String(err?.message || err);
        const prev = (await kvGet(`status:${p}`)) || {};
        await kvSet(`status:${p}`, { ...prev, ok: false, error: msg, error_ts: ts });
        results[p] = { ok: false, error: msg };
      }
    })
  );
  return results;
}
