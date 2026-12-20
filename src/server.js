import http from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { now, kvGet, kvSet, ensureSchema, insertMessage, listMessages, deleteMessage } from "./db.js";
import { PLATFORMS, collectAll, twitchLive, tiktokTokenRequest, instagramExchange, googleTokenRequest, twitchUserTokenRequest } from "./platforms.js";
import { getStats } from "./stats.js";
import { privacyBody, termsBody } from "./legal.js";
import { findVideo, fetchVideoData, summarize, textSummary } from "./video.js";
import { seoHead, robotsTxt, sitemapXml, faviconSvg } from "./seo.js";
import { THEMES, themeById, themeHead, DEFAULT_THEME } from "./themes.js";

// Identifiants publics par défaut (une variable Railway du même nom les remplace)
const env = {
  YOUTUBE_CHANNEL: "UCjotS7_SP6tr8ciV7mr1Pgw",
  TWITCH_LOGIN: "flowpy_cataplexie",
  ...process.env,
};

const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));
const COLLECT_EVERY_MIN = Number(env.COLLECT_EVERY_MIN || 15);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function send(res, status, body, type, cache = "no-store") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": cache });
  res.end(body);
}
const json = (res, data, maxAge = 0, status = 200) =>
  send(res, status, JSON.stringify(data), "application/json; charset=utf-8", maxAge ? `public, max-age=${maxAge}` : "no-store");
const redirect = (res, to) => { res.writeHead(302, { Location: to }); res.end(); };
const page = (res, title, body, status = 200) =>
  send(res, status, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#16142A;background:#F1F2F6}
code{background:#fff;border:1px solid #DCDCE6;border-radius:6px;padding:2px 6px;overflow-wrap:anywhere}
a.btn{display:inline-block;background:#16142A;color:#fff;border-radius:8px;padding:10px 16px;text-decoration:none;font-weight:600;margin:4px 8px 4px 0}
.ok{color:#137a3a}.ko{color:#c0233f}td{padding:6px 10px;border-bottom:1px solid #DCDCE6;vertical-align:top;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%}</style>
${body}`, "text/html; charset=utf-8");

// L'adresse publique du site (Railway la fournit), utilisée pour les retours OAuth
function origin(req) {
  if (env.PUBLIC_URL) return env.PUBLIC_URL.replace(/\/$/, "");
  if (env.RAILWAY_PUBLIC_DOMAIN) return `https://${env.RAILWAY_PUBLIC_DOMAIN}`;
  return `http://${req.headers.host}`;
}

// Tolère les espaces et guillemets collés par erreur autour de la clé (dans Railway ou dans l'adresse)
const cleanKey = (k) => String(k ?? "").trim().replace(/^["']|["']$/g, "").trim();
const isAdmin = (url) => Boolean(cleanKey(env.ADMIN_KEY)) && cleanKey(url.searchParams.get("key")) === cleanKey(env.ADMIN_KEY);

async function newState(platform) {
  const state = crypto.randomUUID();
  await kvSet(`oauth_state:${platform}`, { state, ts: now() });
  return state;
}
async function checkState(platform, state) {
  const s = await kvGet(`oauth_state:${platform}`);
  await kvSet(`oauth_state:${platform}`, { state: null, ts: 0 });
  return s && s.state && s.state === state && now() - s.ts < 900;
}

async function adminPage(res, url, base) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const rows = [];
  for (const [p, def] of Object.entries(PLATFORMS)) {
    const s = await kvGet(`status:${p}`);
    const state = !def.enabled(env)
      ? "Non configuré (variables manquantes)"
      : !s
        ? "Configuré, en attente du premier relevé"
        : s.ok
          ? `<span class="ok">OK</span> · ${esc(JSON.stringify(s.metrics))}`
          : `<span class="ko">Erreur</span> · ${esc(s.error)}`;
    rows.push(`<tr><td><b>${p}</b></td><td>${state}</td></tr>`);
  }
  page(res, "Admin media kit", `<h1>Admin media kit</h1>
<p>Adresses de retour (redirect URI) à déclarer dans les apps TikTok, Instagram et Google :<br>
<code>${esc(base)}/auth/tiktok/callback</code><br><code>${esc(base)}/auth/instagram/callback</code><br><code>${esc(base)}/auth/youtube/callback</code><br><code>${esc(base)}/auth/twitch/callback</code></p>
<p><a class="btn" href="/admin/profile?key=${key}">Modifier le profil (tags, nom, bio…)</a>
<a class="btn" href="/admin/themes?key=${key}">Thèmes de couleurs (tester et comparer)</a>
<a class="btn" href="/admin/messages?key=${key}">Messages reçus (${(await listMessages()).length})</a>
<a class="btn" href="/admin/video?key=${key}">Stats d'une vidéo (promotion)</a></p>
<p><a class="btn" href="/auth/tiktok/start?key=${key}">Connecter TikTok</a>
<a class="btn" href="/auth/instagram/start?key=${key}">Connecter Instagram</a>
<a class="btn" href="/auth/youtube/start?key=${key}">Connecter YouTube (abonnés exacts)</a>
<a class="btn" href="/auth/twitch/start?key=${key}">Connecter Twitch (courbe des followers)</a>
<a class="btn" href="/admin/collect?key=${key}">Faire un relevé maintenant</a>
<a class="btn" href="/">Voir le media kit</a></p>
<table>${rows.join("")}</table>`);
}

/* ---------- Formulaire « Travaillons ensemble » ----------
   Les messages sont gardés en base et listés dans /admin/messages.
   Si DISCORD_WEBHOOK_URL est défini, chaque message est aussi posté dans ce salon Discord. */
const recent = new Map(); // IP → horodatages des derniers envois (anti-spam simple, en mémoire)
const MAX_PER_HOUR = 5;

async function contact(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req, 16000)); } catch { return json(res, { error: "Formulaire invalide" }, 0, 400); }
  const en = body.lang === "en";
  const T = (fr, e) => (en ? e : fr);
  const line = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const m = {
    name: line(body.name, 80), brand: line(body.brand, 80), email: line(body.email, 160),
    details: String(body.details ?? "").replace(/\r/g, "").trim().slice(0, 10000), lang: en ? "en" : "fr",
  };
  const b = parseInt(String(body.budget ?? "").replace(/[^\d]/g, ""), 10);
  m.budget = Number.isFinite(b) && b > 0 ? Math.min(b, 1e9) : null;
  // Champ piège invisible : seuls les robots le remplissent. On répond « envoyé » sans rien garder.
  if (line(body.website, 200)) return json(res, { ok: true });
  if (!m.name || !m.email || !m.details)
    return json(res, { error: T("Merci de remplir ton nom, ton e-mail et les détails du projet.", "Please fill in your name, email and project details.") }, 0, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email))
    return json(res, { error: T("Cette adresse e-mail n'a pas l'air valide.", "That email address doesn't look valid.") }, 0, 400);
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const hits = (recent.get(ip) || []).filter((t) => now() - t < 3600);
  if (hits.length >= MAX_PER_HOUR)
    return json(res, { error: T("Trop de messages envoyés. Réessayez dans une heure, ou écrivez à Flowpy par e-mail.", "Too many messages sent. Try again in an hour, or email Flowpy.") }, 0, 429);
  recent.set(ip, [...hits, now()]);
  await insertMessage(m);
  notifyDiscord(m).catch((e) => console.error("discord:", e.message));
  return json(res, { ok: true });
}

async function notifyDiscord(m) {
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(env.DISCORD_WEBHOOK_URL || "")) return;
  const r = await fetch(env.DISCORD_WEBHOOK_URL, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] }, // jamais de @everyone venant du formulaire
      embeds: [{
        title: `Nouveau message : ${m.brand || m.name}`.slice(0, 250), color: 0xf582ae,
        description: m.details.slice(0, 3500),
        fields: [
          { name: "Nom", value: m.name, inline: true },
          { name: "E-mail", value: m.email, inline: true },
          ...(m.brand ? [{ name: "Studio / marque", value: m.brand, inline: true }] : []),
          ...(m.budget ? [{ name: "Budget", value: `${m.budget.toLocaleString("fr-FR")} €`, inline: true }] : []),
        ],
      }],
    }),
  });
  if (!r.ok) throw new Error(`Discord a répondu ${r.status}`);
}

async function messagesPage(res, url) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const list = await listMessages();
  const date = (ts) => new Date(ts * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
  const reply = (m) => `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(m.brand ? `Flowpy Cataplexie × ${m.brand}` : "Flowpy Cataplexie")}`;
  page(res, "Messages", `<h1>Messages (${list.length})</h1>
<p class="hint">Envoyés depuis le bouton « Me contacter » du media kit.${env.DISCORD_WEBHOOK_URL ? "" : " Ajoute la variable <code>DISCORD_WEBHOOK_URL</code> dans Railway pour être prévenu sur Discord à chaque message."}</p>
${list.length ? "" : "<p>Aucun message pour l'instant.</p>"}
${list.map((m) => `<div style="background:#fff;border:1px solid #DCDCE6;border-radius:10px;padding:14px 16px;margin:12px 0">
  <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b>${esc(m.name)}${m.brand ? ` · ${esc(m.brand)}` : ""}</b><span style="color:#5E5C72">${date(m.ts)}${m.lang === "en" ? " · EN" : ""}</span></div>
  <div><a href="${reply(m)}">${esc(m.email)}</a>${m.budget ? ` · budget ${m.budget.toLocaleString("fr-FR")} €` : ""}</div>
  <p style="white-space:pre-wrap;margin:10px 0">${esc(m.details)}</p>
  <form method="post" action="/admin/messages?key=${key}" style="margin:0" onsubmit="return confirm('Supprimer ce message ?')">
    <input type="hidden" name="del" value="${m.id}"><a class="btn" href="${reply(m)}">Répondre</a><button style="font:inherit;border:1px solid #DCDCE6;background:#fff;border-radius:8px;padding:9px 14px;cursor:pointer">Supprimer</button></form>
</div>`).join("")}
<p><a href="/admin?key=${key}">← Retour à l'admin</a></p>`);
}


/* ---------- Stats d'une vidéo : évaluer une promotion (avant / pendant / après) ---------- */
async function videoPage(res, url) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const q = (url.searchParams.get("q") || "").trim();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("start") || "") ? url.searchParams.get("start") : "";
  const spend = Math.max(0, Number(String(url.searchParams.get("spend") || "").replace(",", ".")) || 0);
  const f = (n, d = 0) => (n == null ? "?" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: d }));
  const form = `<form method="get" action="/admin/video" style="background:#fff;border:1px solid #DCDCE6;border-radius:10px;padding:14px 16px;margin:12px 0">
<input type="hidden" name="key" value="${esc(url.searchParams.get("key"))}">
<p style="margin:0 0 8px"><label>Vidéo (titre, ou lien YouTube)<br><input name="q" value="${esc(q)}" placeholder="Qui a la plus grosse" style="width:100%;font:inherit;padding:8px;box-sizing:border-box"></label></p>
<p style="margin:0 0 8px"><label>Début de la pub (jour de lancement)<br><input type="date" name="start" value="${esc(start)}" style="font:inherit;padding:8px"></label></p>
<p style="margin:0 0 8px"><label>Dépense de la campagne en € (affichée dans Google Ads)<br><input name="spend" value="${spend || ""}" inputmode="decimal" placeholder="15" style="font:inherit;padding:8px;width:8em"></label></p>
<button style="font:inherit;background:#16142A;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer">Voir les chiffres</button></form>`;
  const head = `<h1>Stats d'une vidéo</h1><p style="color:#5E5C72">Sert à décider d'une promotion YouTube, puis à en mesurer l'effet. Lance-la <b>avant</b> la pub (sans date ni dépense) pour avoir l'état de départ, puis <b>après</b> avec le jour de lancement et la dépense. Les données YouTube Analytics ont environ 2 jours de retard.</p>${form}`;
  const foot = `<p><a href="/admin?key=${key}">← Retour à l'admin</a></p>`;
  if (!q) return page(res, "Stats d'une vidéo", head + foot);
  try {
    if (!env.YOUTUBE_API_KEY || !env.YOUTUBE_CHANNEL) return page(res, "Stats d'une vidéo", head + `<p class="ko">YOUTUBE_API_KEY ou YOUTUBE_CHANNEL manquant dans Railway.</p>` + foot);
    const video = await findVideo(env, q);
    if (!video) return page(res, "Stats d'une vidéo", head + `<p class="ko">Aucune vidéo longue trouvée pour « ${esc(q)} ». Essaie avec un autre morceau du titre, ou colle le lien YouTube.</p>` + foot);
    const data = await fetchVideoData(env, video);
    if (data.needsAuth) return page(res, "Stats d'une vidéo", head + `<p class="ko">YouTube Analytics n'est pas (ou plus) connecté.</p><p><a class="btn" href="/auth/youtube/start?key=${key}">Connecter YouTube</a></p>` + foot);
    const s = summarize(data, { adStart: start, spend });
    const maxV = Math.max(1, ...s.days.map((d) => d.views));
    const bars = s.days.slice(-45).map((d) => `<div title="${d.day} : ${f(d.views)} vues, ${f(d.subs)} abonnés" style="flex:1;min-width:4px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">
<div style="width:100%;height:${Math.max(2, Math.round((d.views / maxV) * 100))}px;background:${start && d.day >= start ? "#3D7BFF" : "#9AA0B8"}"></div></div>`).join("");
    const row = (a, b) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`;
    const body = `${head}
<div style="display:flex;gap:14px;align-items:center;margin:16px 0">${video.thumb ? `<img src="${esc(video.thumb)}" alt="" width="160" style="border-radius:8px">` : ""}<div><b>${esc(video.title)}</b><br><span style="color:#5E5C72">Publiée le ${esc(video.published)} · <a href="https://youtu.be/${esc(video.id)}" target="_blank" rel="noopener">voir sur YouTube</a></span></div></div>
${data.errors.length ? `<p class="ko">Données manquantes : ${data.errors.map(esc).join(" · ")}</p>` : ""}
<h2>Résultats depuis la publication</h2>
<table>${row("Vues", f(s.views))}${row("Heures regardées", f(s.hours))}${row("Durée moyenne d'une vue", `${f(s.avgDuration)} s`)}${row("% moyen regardé", `${f(s.avgPercent)} %`)}
${row("Abonnés gagnés / perdus", `${f(s.subsGained)} / ${f(s.subsLost)}`)}${row("Abonnés gagnés pour 1000 vues", `${f(s.subsPer1000, 2)} <span style="font-weight:400;color:#5E5C72">(toute la chaîne, 90 j : ${f(s.channelSubsPer1000, 2)})</span>`)}
${row("Vues venues de la publicité", `${f(s.adViews)} (${f(s.adShare, 1)} %)`)}${row("Vues naturelles", f(s.organicViews))}${row("J'aime · commentaires · partages", `${f(s.likes)} · ${f(s.comments)} · ${f(s.shares)}`)}</table>
<h2>D'où viennent les vues</h2>
<table>${(s.sources || []).map((x) => row(esc(x.type === "ADVERTISING" ? "Publicité YouTube" : x.type), `${f(x.views)} vues (${f(x.share, 1)} %) · ${f(x.hours)} h`)).join("")}</table>
<h2>Vues par jour <span style="font-weight:400;font-size:14px;color:#5E5C72">(45 derniers jours${start ? ", en bleu depuis le lancement de la pub" : ""})</span></h2>
<div style="display:flex;gap:2px;align-items:flex-end;height:104px;background:#fff;border:1px solid #DCDCE6;border-radius:8px;padding:6px">${bars}</div>
${s.period ? `<h2>Depuis le lancement de la pub (${esc(s.period.start)}, ${s.period.days} jours)</h2>
<table>${row("Vues", f(s.period.views))}${row("Abonnés gagnés", f(s.period.subs))}${row("Avant la pub (7 jours précédents)", `${f(s.period.beforeViewsPerDay)} vues/jour · ${f(s.period.beforeSubsPerDay, 2)} abonné/jour`)}
${row("En plus du rythme d'avant", `${f(s.period.extraViews)} vues · ${f(s.period.extraSubs, 1)} abonnés`)}</table>` : start ? "" : `<p style="color:#5E5C72">Ajoute le jour de lancement de la pub pour voir l'effet avant / pendant.</p>`}
${s.costs ? `<h2>Coût (${f(s.costs.spend, 2)} €)</h2>
<table>${row("Par 1000 vues de pub", `${f(s.costs.per1000AdViews, 2)} €`)}${row("Par heure regardée", `${f(s.costs.perHourWatched, 2)} €`)}${row("Par abonné gagné pendant la pub", s.costs.perSub != null ? `${f(s.costs.perSub, 2)} €` : "aucun abonné")}${row("Par abonné en plus du rythme d'avant", s.costs.perExtraSub != null ? `${f(s.costs.perExtraSub, 2)} €` : "aucun abonné en plus")}</table>
<p style="color:#5E5C72">Les vues de publicité comptent toutes celles de la vidéo : si une autre pub a tourné avant, le coût par vue est faussé.</p>` : ""}
<h2>Résumé à copier</h2>
<textarea readonly rows="10" style="width:100%;box-sizing:border-box;font:13px/1.4 ui-monospace,monospace;padding:8px" onclick="this.select()">${esc(textSummary(video, s))}</textarea>
${foot}`;
    return page(res, "Stats d'une vidéo", body);
  } catch (err) {
    console.error("stats vidéo :", err.message);
    return page(res, "Stats d'une vidéo", head + `<p class="ko">Erreur : ${esc(err.message)}</p><p>Si le message parle d'autorisation ou de jeton, reconnecte YouTube depuis l'admin.</p><p><a class="btn" href="/auth/youtube/start?key=${key}">Connecter YouTube</a></p>` + foot, 502);
  }
}

/* ---------- Thèmes de couleurs : tester, comparer, appliquer ---------- */
const themeCard = (t, current, key) => {
  const v = t.vars, s = Object.entries(v).map(([k, val]) => `--${k}:${val}`).join(";");
  const f = t.font ? `font-family:'${t.font}',sans-serif` : "font-family:Poppins,sans-serif";
  const sw = (h, l) => `<span class="sw" title="${l} ${h}"><i style="background:${h}"></i>${h}</span>`;
  const isCur = t.id === current;
  return `<article class="tc${isCur ? " cur" : ""}" id="${t.id}">
  <div class="mock" style="${s};background:var(--bg);color:var(--ink)">
    <div style="display:flex;align-items:center;gap:10px"><span class="av" style="background:var(--card);border-color:var(--accent);color:var(--ink);${f}">FC</span><b style="${f};font-size:20px;text-transform:uppercase">Flowpy Cataplexie</b></div>
    <div style="display:flex;gap:6px;margin:10px 0"><span class="ch" style="border-color:var(--chip-line,var(--ink));color:var(--chip-ink,var(--ink))">Horreur</span><span class="ch" style="border-color:var(--chip-line,var(--ink));color:var(--chip-ink,var(--ink))">Jeux indé</span></div>
    <div style="display:flex;gap:8px"><div class="mt" style="background:var(--tile)"><small style="color:var(--muted)">AUDIENCE</small><b style="${f}">2 844</b></div><div class="mt" style="background:var(--tile)"><small style="color:var(--muted)">VUES</small><b style="${f}">403K</b></div></div>
    <span class="bt" style="background:var(--accent);color:var(--on-accent)">Me contacter</span>
  </div>
  <div class="inf">
    <h3>${t.name}${t.base ? ' <em>base</em>' : ''}${t.fav ? ' <em>favori</em>' : ''}${isCur ? ' <em class="ok">appliqué sur le site</em>' : ''}</h3>
    <p>${t.mood}</p>
    <div class="sws">${sw(t.palette.bg, "Fond")}${sw(t.palette.sf, "Cartes")}${sw(t.palette.ink, "Texte")}${sw(t.palette.a, "Accent")}${sw(t.palette.b, "Accent 2")}</div>
    <div class="acts">
      <a class="b" href="/?theme=${t.id}" target="_blank" rel="noopener">Aperçu sur le vrai site</a>
      <label class="b cmp"><input type="checkbox" value="${t.id}"> Comparer</label>
      <form method="post" action="/admin/themes?key=${key}" style="margin:0" onsubmit="return confirm('Appliquer « ${t.name.replace(/'/g, "")} » à tout le site pour tous les visiteurs ?')"><input type="hidden" name="id" value="${t.id}"><button class="b ap" ${isCur ? "disabled" : ""}>${isCur ? "Appliqué" : "Appliquer sur le site"}</button></form>
    </div>
  </div>
</article>`;
};

async function themesPage(res, url) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const current = (themeById(await kvGet("theme_id")) || themeById(DEFAULT_THEME)).id;
  const cmp = (url.searchParams.get("compare") || "").split(",").map(themeById).filter(Boolean).slice(0, 2);
  const style = `<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px 20px 60px;color:#16142A;background:#F1F2F6}main{max-width:1240px;margin:0 auto}
h1{font-size:26px;margin:0 0 4px}.sub{color:#555;margin:0 0 20px;max-width:760px}a{color:inherit}
.top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:16px 0 24px}
.b{display:inline-block;border:1.5px solid #16142A;background:#fff;color:#16142A;border-radius:8px;padding:8px 14px;font:600 14px system-ui;text-decoration:none;cursor:pointer}
.b.ap{background:#16142A;color:#fff}.b:disabled{opacity:.5;cursor:default}.cmp{display:inline-flex;gap:6px;align-items:center}
.gh{font-size:20px;margin:28px 0 12px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:18px}
.tc{background:#fff;border:2px solid #DCDCE6;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}.tc.cur{border-color:#16142A}
.mock{padding:16px}.av{width:40px;height:40px;border-radius:50%;border:3px solid;display:grid;place-items:center;font-size:14px}
.ch{border:1.5px solid;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:600}
.mt{flex:1;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column}.mt small{font-size:10px;font-weight:600;letter-spacing:.05em}.mt b{font-size:22px}
.bt{display:inline-block;margin-top:12px;border-radius:999px;padding:8px 16px;font-size:13px;font-weight:700}
.inf{padding:14px 16px 16px;display:flex;flex-direction:column;gap:8px}.inf h3{margin:0;font-size:18px}.inf p{margin:0;color:#444;font-size:14px}
em{font-style:normal;font-size:11px;font-weight:700;background:#E7E7F0;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:middle}em.ok{background:#D7F2D8;color:#0b5a14}
.sws{display:flex;flex-wrap:wrap;gap:8px}.sw{display:inline-flex;align-items:center;gap:5px;font:12px ui-monospace,monospace;color:#555}.sw i{width:16px;height:16px;border-radius:4px;border:1px solid #0003}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}.col h2{font-size:18px;margin:0 0 8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
iframe{width:100%;border:2px solid #16142A;border-radius:12px;background:#fff;height:78vh}body.mob iframe{max-width:390px;display:block;margin:0 auto}
@media (max-width:860px){.cols{grid-template-columns:1fr}}</style>`;
  const head = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thèmes de couleurs</title>${style}`;
  const nav = `<div class="top"><a class="b" href="/admin?key=${key}">← Admin</a><a class="b" href="/admin/themes?key=${key}">Tous les thèmes</a><button class="b" type="button" id="mob">Voir en taille téléphone</button></div>`;
  const fonts = THEMES.filter((t) => t.font).map((t) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${t.font.replace(/ /g, "+")}${/Condensed|Chakra|Oswald|Syne|Unbounded|Space|Orbitron/.test(t.font) ? ":wght@600;700" : ""}&display=swap">`).join("") + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700&display=swap">';
  if (cmp.length === 2) {
    const body = `<main>${nav}<h1>Comparer</h1><p class="sub">Le vrai site, côte à côte, avec chaque thème. Fais défiler les deux pour comparer les blocs.</p>
<div class="cols">${cmp.map((t) => `<div class="col"><h2>${t.name}${t.id === current ? ' <em class="ok">appliqué sur le site</em>' : ""}
<a class="b" href="/?theme=${t.id}" target="_blank" rel="noopener">Ouvrir</a>
<form method="post" action="/admin/themes?key=${key}" style="margin:0" onsubmit="return confirm('Appliquer « ${t.name.replace(/'/g, "")} » à tout le site pour tous les visiteurs ?')"><input type="hidden" name="id" value="${t.id}"><button class="b ap" ${t.id === current ? "disabled" : ""}>Appliquer</button></form></h2>
<iframe src="/?theme=${t.id}&bare=1" title="${t.name}"></iframe></div>`).join("")}</div></main>
<script>document.getElementById("mob").onclick=()=>document.body.classList.toggle("mob")</script>`;
    return send(res, 200, head + body, "text/html; charset=utf-8");
  }
  const applied = url.searchParams.get("applied");
  const body = `<main>${nav.replace(/<button[\s\S]*?<\/button>/, "")}<h1>Thèmes de couleurs</h1>
<p class="sub">Teste chaque palette sur le vrai site (« Aperçu »), coche deux thèmes pour les voir côte à côte, puis applique celui que tu choisis. Le thème « Actuel » est le rose d'origine : tu peux toujours y revenir. Un aperçu ne change rien pour les visiteurs.</p>
${applied ? `<p><b>Thème appliqué.</b> Le site l'affiche maintenant à tous les visiteurs.</p>` : ""}
<div class="top"><button class="b ap" type="button" id="go" disabled>Comparer les 2 thèmes cochés</button><span id="hint" style="color:#555;font-size:14px">Coche 2 thèmes avec « Comparer ».</span></div>
<h2 class="gh">Thème d'origine</h2><div class="grid">${THEMES.filter((t) => t.base).map((t) => themeCard(t, current, key)).join("")}</div>
<h2 class="gh">Mes favoris</h2><div class="grid">${THEMES.filter((t) => t.fav).map((t) => themeCard(t, current, key)).join("")}</div>
<h2 class="gh">Les autres propositions</h2><div class="grid">${THEMES.filter((t) => !t.base && !t.fav).map((t) => themeCard(t, current, key)).join("")}</div></main>${fonts}
<script>
const boxes=[...document.querySelectorAll('.cmp input')],go=document.getElementById('go'),hint=document.getElementById('hint');
const upd=()=>{const on=boxes.filter(b=>b.checked);boxes.forEach(b=>{b.disabled=!b.checked&&on.length>=2});go.disabled=on.length!==2;hint.textContent=on.length===2?'Prêt à comparer.':'Coche 2 thèmes avec « Comparer » ('+on.length+'/2).'};
boxes.forEach(b=>b.addEventListener('change',upd));
go.onclick=()=>{location.href='/admin/themes?key=${key}&compare='+boxes.filter(b=>b.checked).map(b=>b.value).join(',')};
</script>`;
  return send(res, 200, head + body, "text/html; charset=utf-8");
}

/* ---------- Profil modifiable depuis /admin ----------
   profile.json donne les valeurs de départ ; ce qui est modifié dans l'admin est gardé en base et passe devant. */
const MAX_TAGS = 12;
async function getProfile() {
  const base = JSON.parse(await readFile(join(PUBLIC_DIR, "profile.json"), "utf8"));
  return { ...base, ...((await kvGet("profile")) || {}) };
}

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > limit) { reject(new Error("Formulaire trop long")); req.destroy(); } });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function saveProfile(req) {
  const form = new URLSearchParams(await readBody(req));
  const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const tags = [...new Set(form.getAll("tag").map((t) => clean(t, 40)).filter(Boolean))].slice(0, MAX_TAGS);
  const edits = {
    name: clean(form.get("name"), 80),
    location: clean(form.get("location"), 80),
    tags,
    // La bio garde ses retours à la ligne
    bio: String(form.get("bio") ?? "").replace(/\r/g, "").trim().slice(0, 2000),
    bio_en: String(form.get("bio_en") ?? "").replace(/\r/g, "").trim().slice(0, 2000),
  };
  if (!edits.name) delete edits.name; // le nom ne peut pas être vide
  // Studios partenaires : une ligne = studio, jeu, logo, lien (les liens doivent être en http/https)
  const link = (v) => { const u = clean(v, 500); return /^https?:\/\//i.test(u) ? u : ""; };
  // Logo hébergé sur le site (dossier public/partners/) ou lien https
  const siteLogo = (v) => { const u = clean(v, 200); return /^\/?partners\/[\w.-]+$/.test(u) ? u : ""; };
  const [bn, bg, bl, bu] = ["b_name", "b_game", "b_logo", "b_url"].map((k) => form.getAll(k));
  edits.brands = bn.map((n, i) => ({ name: clean(n, 60), game: clean(bg[i], 80), logo: siteLogo(bl[i]) || link(bl[i]), url: link(bu[i]) }))
    .filter((b) => b.name).slice(0, MAX_BRANDS);
  // Chiffres saisis à la main pour les plateformes pas encore connectées (« 28 800 » ou « 28800 »)
  const int = (v) => {
    const n = parseInt(String(v ?? "").replace(/[\s.,]/g, ""), 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  edits.manual = {
    date: new Date().toISOString().slice(0, 10),
    tiktok: { followers: int(form.get("m_tiktok_followers")), likes: int(form.get("m_tiktok_likes")), videos: int(form.get("m_tiktok_videos")) },
    instagram: { followers: int(form.get("m_instagram_followers")), posts: int(form.get("m_instagram_posts")) },
  };
  await kvSet("profile", edits);
}

const MAX_BRANDS = 24;

// Catégories génériques (comme sur les media kits Beacons), classées de la plus pertinente à la moins
const GENERIC_TAGS = [
  "Gaming", "Horreur", "Divertissement", "Humour", "Streaming",
  "Jeux vidéo", "Vidéos courtes", "Communauté", "Pop culture", "Collaborations",
  "Tech", "Lifestyle", "Anime & manga", "Musique", "Éducation",
];
// Idées plus précises tirées du contenu de la chaîne (classées de la plus vendeuse à la moins prioritaire)
const SUGGESTED_TAGS = [
  "Jeux d'horreur", "Jeux indé", "Shorts gaming", "Coop entre potes", "Humour",
  "Jumpscares & réactions", "Séries let's play", "Jeux narratifs", "Collectif AFK TV", "Découvertes Steam",
  "Let's play commenté", "Live Twitch", "Communauté Discord", "Simulateurs absurdes", "Soulslike",
  "Backrooms & liminal", "Créateur francophone", "Hauts-de-France", "Invités & collabs", "Montage dynamique",
];

async function profilePage(res, url) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const p = await getProfile();
  const tagInput = (t = "") =>
    `<div class="tagrow"><input name="tag" value="${esc(t)}" maxlength="40" placeholder="Ex. MINECRAFT"><button type="button" class="del" aria-label="Supprimer ce tag">✕</button></div>`;
  const brandRow = (b = {}) => `<fieldset class="brandrow">
    <input name="b_name" value="${esc(b.name ?? "")}" maxlength="60" placeholder="Studio (ex. Ubisoft)">
    <input name="b_game" value="${esc(b.game ?? "")}" maxlength="80" placeholder="Jeu (facultatif)">
    <input name="b_logo" value="${esc(b.logo ?? "")}" maxlength="500" placeholder="Lien du logo https://… (facultatif)">
    <input name="b_url" value="${esc(b.url ?? "")}" maxlength="500" placeholder="Lien de ta vidéo https://… (facultatif)">
    <button type="button" class="del" aria-label="Supprimer ce studio">✕</button></fieldset>`;
  const brands = (p.brands || []).map((b) => (Array.isArray(b) ? { name: b[0], logo: b[1] } : b));
  page(res, "Modifier le profil", `<h1>Modifier le profil</h1>
${url.searchParams.has("saved") ? '<p class="ok"><b>Enregistré.</b> Le media kit est à jour.</p>' : ""}
<style>
label{display:block;font-weight:600;margin:18px 0 6px}
input,textarea{width:100%;font:inherit;padding:10px 12px;border:1px solid #DCDCE6;border-radius:8px;background:#fff;color:inherit}
textarea{min-height:140px;resize:vertical}
.tagrow{display:flex;gap:8px;margin-bottom:8px}
.tagrow input{text-transform:uppercase}
button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:10px 16px;cursor:pointer}
.del{background:#fff;border:1px solid #DCDCE6}
.add{background:#fff;border:1px dashed #16142A}
.save{background:#16142A;color:#fff;margin-top:24px}
.hint{color:#5E5C72;font-size:14px;margin:4px 0 8px}
#sugg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.sug{background:#fff;border:1px solid #DCDCE6;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;text-transform:uppercase}
.sug[aria-pressed="true"]{background:#16142A;color:#fff;border-color:#16142A}
.brandrow{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;border:1px solid #DCDCE6;border-radius:8px;padding:10px;margin:0 0 10px}
.brandrow input:nth-child(3),.brandrow input:nth-child(4){grid-column:1/3}
.brandrow .del{grid-row:1;grid-column:3}
</style>
<form method="post" action="/admin/profile?key=${key}">
  <label for="name">Nom</label><input id="name" name="name" value="${esc(p.name)}" maxlength="80" required>
  <label for="location">Localisation</label><input id="location" name="location" value="${esc(p.location)}" maxlength="80" placeholder="Laisse vide pour la cacher">
  <label>Tags</label>
  <p class="hint">Les pastilles sous ton nom (jeux, thèmes…). ${MAX_TAGS} au maximum, dans l'ordre affiché.</p>
  <p class="hint">Clique pour ajouter ou retirer (5 conseillés). <b>Catégories génériques</b>, comme sur les media kits Beacons :</p>
  <div id="sugg">${GENERIC_TAGS.map((t) => `<button type="button" class="sug" data-t="${esc(t)}">${esc(t)}</button>`).join("")}
  <p class="hint" style="width:100%;margin:8px 0 2px"><b>Plus précis</b>, tirés de tes vidéos :</p>
  ${SUGGESTED_TAGS.map((t) => `<button type="button" class="sug" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
  <div id="tags">${(p.tags || []).map(tagInput).join("")}${tagInput()}</div>
  <button type="button" class="add" id="add">+ Ajouter un tag</button>
  <label for="bio">Bio</label><textarea id="bio" name="bio" maxlength="2000">${esc(p.bio)}</textarea>
  <label for="bio_en">Bio en anglais</label>
  <p class="hint">Affichée sur la version anglaise de la page (…/?lang=en). Laisse vide pour afficher la bio française.</p>
  <textarea id="bio_en" name="bio_en" maxlength="2000">${esc(p.bio_en)}</textarea>
  <h2 style="margin-top:32px">Studios partenaires</h2>
  <p class="hint">Les studios et éditeurs qui t'ont envoyé une clé de jeu en échange d'une vidéo ou d'un live. Le logo est un lien vers une image (clic droit sur le logo du studio → « Copier l'adresse de l'image ») ; sans logo, l'initiale s'affiche. Laisse la liste vide pour cacher la section.</p>
  <div id="brandsBox">${brands.map(brandRow).join("")}${brandRow()}</div>
  <button type="button" class="add" id="addBrand">+ Ajouter un studio</button>
  <h2 style="margin-top:32px">Chiffres manuels</h2>
  <p class="hint">Pour TikTok et Instagram tant qu'ils ne sont pas connectés. Dès que la connexion fonctionne, les chiffres officiels les remplacent automatiquement. Laisse vide pour ne rien afficher.</p>
  ${[
    ["m_tiktok_followers", "Abonnés TikTok", p.manual?.tiktok?.followers],
    ["m_tiktok_likes", "J'aime TikTok", p.manual?.tiktok?.likes],
    ["m_tiktok_videos", "Vidéos TikTok", p.manual?.tiktok?.videos],
    ["m_instagram_followers", "Followers Instagram", p.manual?.instagram?.followers],
    ["m_instagram_posts", "Publications Instagram", p.manual?.instagram?.posts],
  ].map(([n, l, v]) => `<label for="${n}">${l}</label><input id="${n}" name="${n}" inputmode="numeric" value="${esc(v ?? "")}" placeholder="Ex. 1250">`).join("")}
  <button class="save" type="submit">Enregistrer</button>
</form>
<p><a href="/admin?key=${key}">← Retour à l'admin</a> · <a href="/" target="_blank">Voir le media kit</a></p>
<script>
const box = document.getElementById("tags"), tpl = ${JSON.stringify(tagInput())};
// Sélecteur de tags suggérés, synchronisé avec les champs
const norm = (t) => t.trim().toUpperCase();
const inputs = () => [...box.querySelectorAll('input[name="tag"]')];
const syncSugg = () => {
  const cur = new Set(inputs().map((i) => norm(i.value)).filter(Boolean));
  document.querySelectorAll(".sug").forEach((b) => b.setAttribute("aria-pressed", cur.has(norm(b.dataset.t))));
};
document.getElementById("sugg").addEventListener("click", (e) => {
  const b = e.target.closest(".sug"); if (!b) return;
  const hit = inputs().find((i) => norm(i.value) === norm(b.dataset.t));
  if (hit) hit.parentElement.remove();
  else {
    let empty = inputs().find((i) => !i.value.trim());
    if (!empty) {
      if (box.children.length >= ${MAX_TAGS}) return alert("${MAX_TAGS} tags au maximum");
      box.insertAdjacentHTML("beforeend", tpl); empty = box.lastElementChild.querySelector("input");
    }
    empty.value = b.dataset.t;
    if (!inputs().some((i) => !i.value.trim())) box.insertAdjacentHTML("beforeend", tpl);
  }
  syncSugg();
});
box.addEventListener("input", syncSugg);
box.addEventListener("click", () => setTimeout(syncSugg));
syncSugg();
const bbox = document.getElementById("brandsBox"), btpl = ${JSON.stringify(brandRow())};
for (const b of [box, bbox]) b.addEventListener("click", (e) => { if (e.target.classList.contains("del")) e.target.parentElement.remove(); });
document.getElementById("addBrand").addEventListener("click", () => {
  if (bbox.children.length >= ${MAX_BRANDS}) return alert("${MAX_BRANDS} studios au maximum");
  bbox.insertAdjacentHTML("beforeend", btpl); bbox.lastElementChild.querySelector("input").focus();
});
document.getElementById("add").addEventListener("click", () => {
  if (box.children.length >= ${MAX_TAGS}) return alert("${MAX_TAGS} tags au maximum");
  box.insertAdjacentHTML("beforeend", tpl); box.lastElementChild.querySelector("input").focus();
});
</script>`);
}

async function serveStatic(req, res, pathname, lang, themeParam) {
  const rel = normalize(decodeURIComponent(pathname === "/" ? "/index.html" : pathname)).replace(/^([/\\])+/, "");
  if (rel.startsWith("..")) return send(res, 404, "Introuvable", "text/plain; charset=utf-8");
  try {
    const file = await readFile(join(PUBLIC_DIR, rel));
    // Page d'accueil : on y insère les balises d'aperçu de lien et de référencement (les robots n'exécutent pas le JavaScript)
    if (rel === "index.html") {
      const l = lang === "en" ? "en" : "fr";
      // Thème : ?theme=… (pour tester), sinon celui appliqué depuis /admin/themes, sinon le thème d'origine
      const theme = themeById(themeParam) || themeById(await kvGet("theme_id")) || themeById(DEFAULT_THEME);
      const head = seoHead(await getProfile(), l, origin(req), theme.vars.bg);
      const html = file.toString("utf8").replace("<title>Media Kit</title>", () => head).replace("</head>", () => `${themeHead(theme)}\n</head>`).replace('<html lang="fr">', `<html lang="${l}">`);
      return send(res, 200, html, TYPES[".html"], "no-cache");
    }
    const ext = extname(rel).toLowerCase();
    const type = TYPES[ext] || "application/octet-stream";
    // Page, scripts et styles : le navigateur revérifie à chaque visite (réponse 304 si rien n'a changé),
    // pour que chaque mise à jour du site s'affiche tout de suite. Les images restent en cache 1 h.
    const fresh = [".html", ".js", ".css", ".json"].includes(ext);
    const etag = `"${createHash("sha1").update(file).digest("base64url").slice(0, 16)}"`;
    if (req.headers["if-none-match"] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    res.setHeader("ETag", etag);
    send(res, 200, file, type, fresh ? "no-cache" : "public, max-age=3600");
  } catch {
    send(res, 404, "Introuvable", "text/plain; charset=utf-8");
  }
}

async function handle(req, res) {
  const base = origin(req);
  const url = new URL(req.url, base);
  const path = url.pathname;

  if (path === "/health") return send(res, 200, "ok", "text/plain");
  if (path === "/robots.txt") return send(res, 200, robotsTxt(base), "text/plain; charset=utf-8", "public, max-age=3600");
  if (path === "/sitemap.xml") return send(res, 200, sitemapXml(base), "application/xml; charset=utf-8", "public, max-age=3600");
  if (path === "/favicon.svg") return send(res, 200, faviconSvg, "image/svg+xml", "public, max-age=86400");
  if (path === "/confidentialite") return page(res, "Politique de confidentialité", privacyBody);
  if (path === "/conditions") return page(res, "Conditions d'utilisation", termsBody);
  if (path === "/api/profile") return json(res, await getProfile());
  if (path === "/api/themes") return json(res, THEMES.map(({ id, name, base }) => ({ id, name, base })));
  if (path === "/api/stats") return json(res, await getStats(url.searchParams.get("range")), 60);
  if (path === "/api/contact" && req.method === "POST") return contact(req, res);
  if (path === "/api/live") {
    try { return json(res, await twitchLive(env), 30); }
    catch (err) { console.error("live:", err.message); return json(res, { enabled: true, live: false }, 30); }
  }

  // Retours OAuth (protégés par un "state" à usage unique)
  if (path === "/auth/tiktok/callback" || path === "/auth/instagram/callback" || path === "/auth/youtube/callback" || path === "/auth/twitch/callback") {
    const platform = path.split("/")[2];
    const label = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", twitch: "Twitch" }[platform];
    if (!(await checkState(platform, url.searchParams.get("state"))))
      return page(res, "Lien expiré", "<p>Lien expiré ou invalide. Recommence depuis /admin.</p>", 400);
    if (url.searchParams.get("error"))
      return page(res, "Refusé", `<p>${label} a refusé : ${esc(url.searchParams.get("error_description") || url.searchParams.get("error"))}</p>`, 400);
    const code = (url.searchParams.get("code") || "").replace(/#_$/, "");
    const redirectUri = `${base}${path}`;
    if (platform === "tiktok") await tiktokTokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
    else if (platform === "youtube") await googleTokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
    else if (platform === "twitch") await twitchUserTokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
    else await instagramExchange(env, code, redirectUri);
    collectAll(env).catch((e) => console.error(e));
    return page(res, `${label} connecté`, `<h1>${label} est connecté</h1><p><a href="/admin?key=">Retour à l'admin</a> (ajoute ta clé dans l'adresse) ou ferme cette page.</p>`);
  }

  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/auth/")) {
    if (!isAdmin(url)) return page(res, "Accès refusé", "<p>Clé admin manquante ou incorrecte.</p>", 403);
    if (path === "/admin") return adminPage(res, url, base);
    if (path === "/admin/profile") {
      if (req.method === "POST") {
        await saveProfile(req);
        return redirect(res, `/admin/profile?key=${encodeURIComponent(url.searchParams.get("key"))}&saved=1`);
      }
      return profilePage(res, url);
    }
    if (path === "/admin/themes") {
      if (req.method === "POST") {
        const id = new URLSearchParams(await readBody(req)).get("id");
        if (themeById(id)) await kvSet("theme_id", id);
        return redirect(res, `/admin/themes?key=${encodeURIComponent(url.searchParams.get("key"))}&applied=${encodeURIComponent(id)}`);
      }
      return themesPage(res, url);
    }
    if (path === "/admin/messages") {
      if (req.method === "POST") {
        const id = parseInt(new URLSearchParams(await readBody(req)).get("del"), 10);
        if (Number.isFinite(id)) await deleteMessage(id);
        return redirect(res, `/admin/messages?key=${encodeURIComponent(url.searchParams.get("key"))}`);
      }
      return messagesPage(res, url);
    }
    if (path === "/admin/video") return videoPage(res, url);
    if (path === "/admin/collect") return json(res, await collectAll(env));
    if (path === "/auth/tiktok/start") {
      const q = new URLSearchParams({
        client_key: env.TIKTOK_CLIENT_KEY || "",
        scope: "user.info.basic,user.info.profile,user.info.stats,video.list",
        response_type: "code",
        redirect_uri: `${base}/auth/tiktok/callback`,
        state: await newState("tiktok"),
      });
      return redirect(res, `https://www.tiktok.com/v2/auth/authorize/?${q}`);
    }
    if (path === "/auth/instagram/start") {
      const q = new URLSearchParams({
        client_id: env.INSTAGRAM_CLIENT_ID || "",
        redirect_uri: `${base}/auth/instagram/callback`,
        response_type: "code",
        scope: "instagram_business_basic,instagram_business_manage_insights",
        state: await newState("instagram"),
      });
      return redirect(res, `https://www.instagram.com/oauth/authorize?${q}`);
    }
    if (path === "/auth/twitch/start") {
      const q = new URLSearchParams({
        client_id: env.TWITCH_CLIENT_ID || "",
        redirect_uri: `${base}/auth/twitch/callback`,
        response_type: "code",
        scope: "moderator:read:followers",
        state: await newState("twitch"),
      });
      return redirect(res, `https://id.twitch.tv/oauth2/authorize?${q}`);
    }
    if (path === "/auth/youtube/start") {
      const q = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID || "",
        redirect_uri: `${base}/auth/youtube/callback`,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/yt-analytics.readonly",
        access_type: "offline", // pour recevoir un refresh_token
        prompt: "consent",
        state: await newState("youtube"),
      });
      return redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${q}`);
    }
  }

  return serveStatic(req, res, path, url.searchParams.get("lang"), url.searchParams.get("theme"));
}

/* ---------- Démarrage ---------- */
await ensureSchema();

http
  .createServer((req, res) =>
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) json(res, { error: "Erreur serveur" }, 0, 500);
    })
  )
  .listen(Number(env.PORT || 3000), () => console.log(`Media kit en ligne sur le port ${env.PORT || 3000}`));

async function tick() {
  const r = await collectAll(env).catch((e) => ({ error: e.message }));
  console.log(new Date().toISOString(), "relevé :", JSON.stringify(r));
}
tick();
setInterval(tick, COLLECT_EVERY_MIN * 60 * 1000);
