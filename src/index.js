import { now, kvGet, kvSet } from "./db.js";
import { PLATFORMS, collectAll, twitchLive, tiktokTokenRequest, instagramExchange } from "./platforms.js";
import { getStats } from "./stats.js";

const json = (data, maxAge = 0, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });

const page = (title, body, status = 200) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#16142A;background:#F1F2F6}
code,pre{background:#fff;border:1px solid #DCDCE6;border-radius:6px;padding:2px 6px}pre{padding:12px;overflow:auto;white-space:pre-wrap}
a.btn,button{display:inline-block;background:#16142A;color:#fff;border:0;border-radius:8px;padding:10px 16px;text-decoration:none;font:inherit;font-weight:600;cursor:pointer;margin:4px 8px 4px 0}
.ok{color:#137a3a}.ko{color:#c0233f}td{padding:6px 10px;border-bottom:1px solid #DCDCE6;vertical-align:top}table{border-collapse:collapse;width:100%}</style>
${body}`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function isAdmin(env, url) {
  return Boolean(env.ADMIN_KEY) && url.searchParams.get("key") === env.ADMIN_KEY;
}

async function newState(env, platform) {
  const state = crypto.randomUUID();
  await kvSet(env, `oauth_state:${platform}`, { state, ts: now() });
  return state;
}

async function checkState(env, platform, state) {
  const s = await kvGet(env, `oauth_state:${platform}`);
  await kvSet(env, `oauth_state:${platform}`, { state: null, ts: 0 });
  return s && s.state && s.state === state && now() - s.ts < 900;
}

async function adminPage(env, url) {
  const key = encodeURIComponent(url.searchParams.get("key"));
  const rows = [];
  for (const [p, def] of Object.entries(PLATFORMS)) {
    const s = await kvGet(env, `status:${p}`);
    const state = !def.enabled(env)
      ? "Non configuré (variables manquantes)"
      : !s
        ? "Configuré, en attente du premier relevé"
        : s.ok
          ? `<span class="ok">OK</span> · ${esc(JSON.stringify(s.metrics))}`
          : `<span class="ko">Erreur</span> · ${esc(s.error)}`;
    rows.push(`<tr><td><b>${p}</b></td><td>${state}</td></tr>`);
  }
  return page(
    "Admin media kit",
    `<h1>Admin media kit</h1>
<p>Adresse de retour (redirect URI) à déclarer dans les apps TikTok et Instagram :<br>
<code>${esc(url.origin)}/auth/tiktok/callback</code><br><code>${esc(url.origin)}/auth/instagram/callback</code></p>
<p><a class="btn" href="/auth/tiktok/start?key=${key}">Connecter TikTok</a>
<a class="btn" href="/auth/instagram/start?key=${key}">Connecter Instagram</a>
<a class="btn" href="/admin/collect?key=${key}">Faire un relevé maintenant</a>
<a class="btn" href="/">Voir le media kit</a></p>
<table>${rows.join("")}</table>`
  );
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === "/api/stats") return json(await getStats(env, url.searchParams.get("range")), 60);
      if (path === "/api/live") {
        try { return json(await twitchLive(env), 30); }
        catch (err) { console.error(err); return json({ enabled: true, live: false }, 30); }
      }

      // OAuth : retours des plateformes (protégés par le "state" à usage unique)
      if (path === "/auth/tiktok/callback") {
        if (!(await checkState(env, "tiktok", url.searchParams.get("state"))))
          return page("Lien expiré", "<p>Lien expiré ou invalide. Recommence depuis /admin.</p>", 400);
        if (url.searchParams.get("error"))
          return page("Refusé", `<p>TikTok a refusé : ${esc(url.searchParams.get("error_description") || url.searchParams.get("error"))}</p>`, 400);
        await tiktokTokenRequest(env, {
          grant_type: "authorization_code",
          code: url.searchParams.get("code"),
          redirect_uri: `${url.origin}/auth/tiktok/callback`,
        });
        ctx.waitUntil(collectAll(env));
        return page("TikTok connecté", "<h1>TikTok est connecté</h1><p>Tu peux fermer cette page.</p>");
      }
      if (path === "/auth/instagram/callback") {
        if (!(await checkState(env, "instagram", url.searchParams.get("state"))))
          return page("Lien expiré", "<p>Lien expiré ou invalide. Recommence depuis /admin.</p>", 400);
        if (url.searchParams.get("error"))
          return page("Refusé", `<p>Instagram a refusé : ${esc(url.searchParams.get("error_description") || url.searchParams.get("error"))}</p>`, 400);
        const code = (url.searchParams.get("code") || "").replace(/#_$/, "");
        await instagramExchange(env, code, `${url.origin}/auth/instagram/callback`);
        ctx.waitUntil(collectAll(env));
        return page("Instagram connecté", "<h1>Instagram est connecté</h1><p>Tu peux fermer cette page.</p>");
      }

      // Tout ce qui suit demande la clé admin
      if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/auth/")) {
        if (!isAdmin(env, url)) return page("Accès refusé", "<p>Clé admin manquante ou incorrecte.</p>", 403);
        if (path === "/admin") return adminPage(env, url);
        if (path === "/admin/collect") return json(await collectAll(env));
        if (path === "/auth/tiktok/start") {
          const q = new URLSearchParams({
            client_key: env.TIKTOK_CLIENT_KEY,
            scope: "user.info.basic,user.info.profile,user.info.stats",
            response_type: "code",
            redirect_uri: `${url.origin}/auth/tiktok/callback`,
            state: await newState(env, "tiktok"),
          });
          return Response.redirect(`https://www.tiktok.com/v2/auth/authorize/?${q}`, 302);
        }
        if (path === "/auth/instagram/start") {
          const q = new URLSearchParams({
            client_id: env.INSTAGRAM_CLIENT_ID,
            redirect_uri: `${url.origin}/auth/instagram/callback`,
            response_type: "code",
            scope: "instagram_business_basic",
            state: await newState(env, "instagram"),
          });
          return Response.redirect(`https://www.instagram.com/oauth/authorize?${q}`, 302);
        }
      }

      return env.ASSETS.fetch(req);
    } catch (err) {
      console.error(err);
      return json({ error: "Erreur serveur" }, 0, 500);
    }
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(collectAll(env));
  },
};
