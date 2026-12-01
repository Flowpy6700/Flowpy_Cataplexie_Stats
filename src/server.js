import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { now, kvGet, kvSet, ensureSchema } from "./db.js";
import { PLATFORMS, collectAll, twitchLive, tiktokTokenRequest, instagramExchange } from "./platforms.js";
import { getStats } from "./stats.js";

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

const isAdmin = (url) => Boolean(env.ADMIN_KEY) && url.searchParams.get("key") === env.ADMIN_KEY;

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
<p>Adresses de retour (redirect URI) à déclarer dans les apps TikTok et Instagram :<br>
<code>${esc(base)}/auth/tiktok/callback</code><br><code>${esc(base)}/auth/instagram/callback</code></p>
<p><a class="btn" href="/auth/tiktok/start?key=${key}">Connecter TikTok</a>
<a class="btn" href="/auth/instagram/start?key=${key}">Connecter Instagram</a>
<a class="btn" href="/admin/collect?key=${key}">Faire un relevé maintenant</a>
<a class="btn" href="/">Voir le media kit</a></p>
<table>${rows.join("")}</table>`);
}

async function serveStatic(res, pathname) {
  const rel = normalize(decodeURIComponent(pathname === "/" ? "/index.html" : pathname)).replace(/^([/\\])+/, "");
  if (rel.startsWith("..")) return send(res, 404, "Introuvable", "text/plain; charset=utf-8");
  try {
    const file = await readFile(join(PUBLIC_DIR, rel));
    const type = TYPES[extname(rel).toLowerCase()] || "application/octet-stream";
    send(res, 200, file, type, rel === "index.html" || rel === "profile.json" ? "no-cache" : "public, max-age=3600");
  } catch {
    send(res, 404, "Introuvable", "text/plain; charset=utf-8");
  }
}

async function handle(req, res) {
  const base = origin(req);
  const url = new URL(req.url, base);
  const path = url.pathname;

  if (path === "/health") return send(res, 200, "ok", "text/plain");
  if (path === "/api/stats") return json(res, await getStats(url.searchParams.get("range")), 60);
  if (path === "/api/live") {
    try { return json(res, await twitchLive(env), 30); }
    catch (err) { console.error("live:", err.message); return json(res, { enabled: true, live: false }, 30); }
  }

  // Retours OAuth (protégés par un "state" à usage unique)
  if (path === "/auth/tiktok/callback" || path === "/auth/instagram/callback") {
    const platform = path.split("/")[2];
    const label = platform === "tiktok" ? "TikTok" : "Instagram";
    if (!(await checkState(platform, url.searchParams.get("state"))))
      return page(res, "Lien expiré", "<p>Lien expiré ou invalide. Recommence depuis /admin.</p>", 400);
    if (url.searchParams.get("error"))
      return page(res, "Refusé", `<p>${label} a refusé : ${esc(url.searchParams.get("error_description") || url.searchParams.get("error"))}</p>`, 400);
    const code = (url.searchParams.get("code") || "").replace(/#_$/, "");
    const redirectUri = `${base}${path}`;
    if (platform === "tiktok") await tiktokTokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
    else await instagramExchange(env, code, redirectUri);
    collectAll(env).catch((e) => console.error(e));
    return page(res, `${label} connecté`, `<h1>${label} est connecté</h1><p><a href="/admin?key=">Retour à l'admin</a> (ajoute ta clé dans l'adresse) ou ferme cette page.</p>`);
  }

  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/auth/")) {
    if (!isAdmin(url)) return page(res, "Accès refusé", "<p>Clé admin manquante ou incorrecte.</p>", 403);
    if (path === "/admin") return adminPage(res, url, base);
    if (path === "/admin/collect") return json(res, await collectAll(env));
    if (path === "/auth/tiktok/start") {
      const q = new URLSearchParams({
        client_key: env.TIKTOK_CLIENT_KEY || "",
        scope: "user.info.basic,user.info.profile,user.info.stats",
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
        scope: "instagram_business_basic",
        state: await newState("instagram"),
      });
      return redirect(res, `https://www.instagram.com/oauth/authorize?${q}`);
    }
  }

  return serveStatic(res, path);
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
