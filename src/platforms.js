import { now, kvGet, kvSet, getJSON, insertSnapshots } from "./db.js";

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

/* ---------- Les 5 plateformes ----------
   Chaque collecteur renvoie { info, metrics }. "followers" est la métrique principale (abonnés / membres). */
export const PLATFORMS = {
  youtube: {
    enabled: (e) => e.YOUTUBE_API_KEY && e.YOUTUBE_CHANNEL,
    async collect(e) {
      const ch = e.YOUTUBE_CHANNEL.trim();
      const sel = ch.startsWith("@") ? `forHandle=${encodeURIComponent(ch)}` : `id=${encodeURIComponent(ch)}`;
      const d = await getJSON(
        `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&${sel}&key=${encodeURIComponent(e.YOUTUBE_API_KEY)}`
      );
      const c = d.items?.[0];
      if (!c) throw new Error("Chaîne YouTube introuvable : vérifie YOUTUBE_CHANNEL");
      const s = c.statistics;
      return {
        info: { name: c.snippet.title, handle: c.snippet.customUrl || "", url: `https://www.youtube.com/channel/${c.id}` },
        metrics: {
          followers: s.hiddenSubscriberCount ? null : Number(s.subscriberCount),
          views: Number(s.viewCount),
          videos: Number(s.videoCount),
        },
      };
    },
  },

  twitch: {
    enabled: (e) => e.TWITCH_CLIENT_ID && e.TWITCH_CLIENT_SECRET && e.TWITCH_LOGIN,
    async collect(e) {
      const u = await twitchUser(e);
      const f = await helix(e, `channels/followers?broadcaster_id=${u.id}`);
      const s = (await helix(e, `streams?user_id=${u.id}`)).data?.[0];
      return {
        info: { name: u.display_name, handle: `@${u.login}`, url: `https://www.twitch.tv/${u.login}` },
        metrics: { followers: f.total, viewers: s ? s.viewer_count : 0 },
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
      return {
        info: { name: u.display_name, handle: u.username ? `@${u.username}` : "", url: u.profile_deep_link || "" },
        metrics: { followers: u.follower_count, likes: u.likes_count, videos: u.video_count },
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
      return {
        info: { name: u.name || u.username, handle: `@${u.username}`, url: `https://www.instagram.com/${u.username}` },
        metrics: { followers: u.followers_count, posts: u.media_count },
      };
    },
  },

  discord: {
    enabled: (e) => e.DISCORD_TOKEN && e.DISCORD_GUILD_ID,
    async collect(e) {
      const base = `https://discord.com/api/v10/guilds/${encodeURIComponent(e.DISCORD_GUILD_ID)}`;
      const opts = { headers: { Authorization: `Bot ${e.DISCORD_TOKEN}`, "User-Agent": "DiscordBot (mediakit, 1.0)" } };
      const g = await getJSON(`${base}?with_counts=true`, opts);
      // Les salons sont un bonus : si le bot ne peut pas les lire, le reste s'affiche quand même
      let text = null, voice = null;
      try {
        const channels = await getJSON(`${base}/channels`, opts);
        text = channels.filter((c) => [0, 5, 15, 16].includes(c.type)).length; // texte, annonces, forums, médias
        voice = channels.filter((c) => [2, 13].includes(c.type)).length;      // vocaux, conférences
      } catch { /* permissions insuffisantes */ }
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
          text_channels: text,
          voice_channels: voice,
          roles: g.roles?.length ?? null,
          emojis: g.emojis?.length ?? null,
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
        await kvSet(`status:${p}`, { ok: true, ts, info: r.info, metrics: r.metrics });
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
