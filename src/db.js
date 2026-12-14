import pg from "pg";

export const now = () => Math.floor(Date.now() / 1000);

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL manquant : relie la base Postgres au service dans Railway");

// Les connexions internes Railway (*.railway.internal) n'utilisent pas SSL ; les adresses publiques oui
const ssl = /railway\.internal|localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false };
const pool = new pg.Pool({ connectionString: url, ssl, max: 3 });

const q = (text, params) => pool.query(text, params);

// Tables préfixées "mediakit_" pour ne jamais toucher aux tables de ton bot
export async function ensureSchema() {
  await q(`CREATE TABLE IF NOT EXISTS mediakit_snapshots (
    platform TEXT NOT NULL, metric TEXT NOT NULL, value DOUBLE PRECISION NOT NULL, ts BIGINT NOT NULL)`);
  await q("CREATE INDEX IF NOT EXISTS mediakit_snapshots_idx ON mediakit_snapshots (platform, metric, ts)");
  await q("CREATE INDEX IF NOT EXISTS mediakit_snapshots_ts_idx ON mediakit_snapshots (ts)");
  await q("CREATE TABLE IF NOT EXISTS mediakit_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated BIGINT NOT NULL)");
  await q(`CREATE TABLE IF NOT EXISTS mediakit_messages (
    id SERIAL PRIMARY KEY, ts BIGINT NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL, email TEXT NOT NULL,
    budget INTEGER, details TEXT NOT NULL, lang TEXT NOT NULL)`);
}

/* ---------- Messages du formulaire « Travaillons ensemble » ---------- */
export async function insertMessage(m) {
  await q("INSERT INTO mediakit_messages (ts, name, brand, email, budget, details, lang) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [now(), m.name, m.brand, m.email, m.budget, m.details, m.lang]);
}
export async function listMessages(limit = 200) {
  const { rows } = await q("SELECT * FROM mediakit_messages ORDER BY ts DESC LIMIT $1", [limit]);
  return rows.map((r) => ({ ...r, ts: Number(r.ts) }));
}
export async function deleteMessage(id) {
  await q("DELETE FROM mediakit_messages WHERE id = $1", [id]);
}

export async function kvGet(k) {
  const { rows } = await q("SELECT v FROM mediakit_kv WHERE k = $1", [k]);
  return rows[0] ? JSON.parse(rows[0].v) : null;
}

export async function kvSet(k, v) {
  await q(
    "INSERT INTO mediakit_kv (k, v, updated) VALUES ($1, $2, $3) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated = EXCLUDED.updated",
    [k, JSON.stringify(v), now()]
  );
}

export async function kvList(prefix) {
  const { rows } = await q("SELECT k, v FROM mediakit_kv WHERE k LIKE $1", [`${prefix}%`]);
  return rows.map((r) => ({ k: r.k, v: JSON.parse(r.v) }));
}

export async function insertSnapshots(platform, metrics, ts) {
  const entries = Object.entries(metrics).filter(([, v]) => Number.isFinite(v));
  if (!entries.length) return;
  const values = entries.map((_, i) => `($1, $${i * 2 + 2}, $${i * 2 + 3}, $${entries.length * 2 + 2})`).join(", ");
  await q(`INSERT INTO mediakit_snapshots (platform, metric, value, ts) VALUES ${values}`, [platform, ...entries.flat(), ts]);
}

// Un point par "bucket" (ex. 1 h) : la valeur max de chaque intervalle
export async function series(since, bucket) {
  const { rows } = await q(
    `SELECT platform, metric, MIN(ts) AS t, MAX(value) AS v
     FROM mediakit_snapshots WHERE ts >= $2
     GROUP BY platform, metric, (ts / $1) ORDER BY t`,
    [bucket, since]
  );
  return rows.map((r) => ({ platform: r.platform, metric: r.metric, t: Number(r.t), v: Number(r.v) }));
}

// Moyenne, minimum et maximum de chaque métrique sur la période (ex. pic de membres en ligne).
// Pour un compteur qui ne fait que monter (messages, minutes en vocal), max − min = ce qui a été gagné sur la période.
export async function aggregates(since) {
  const { rows } = await q(
    `SELECT platform, metric, AVG(value) AS avg, MIN(value) AS min, MAX(value) AS max, MIN(ts) AS first
     FROM mediakit_snapshots WHERE ts >= $1 GROUP BY platform, metric`,
    [since]
  );
  return rows.map((r) => ({ platform: r.platform, metric: r.metric, avg: Number(r.avg), min: Number(r.min), max: Number(r.max), first: Number(r.first) }));
}

/* Activité du serveur Discord, lue (sans rien écrire) dans la table « Member » du bot AFK TV.
   statMessagesSent : messages envoyés par chaque membre. statVoiceSeconds : malgré son nom, le bot y ajoute
   des MINUTES passées en vocal (voiceStateUpdate.ts). Renvoie null si la table n'existe pas. */
export async function discordActivity(guildId) {
  try {
    const { rows } = await q(
      `SELECT COALESCE(SUM("statMessagesSent"), 0) AS messages, COALESCE(SUM("statVoiceSeconds"), 0) AS voice_minutes,
              COUNT(*) FILTER (WHERE "lastActivityDate" >= NOW() - INTERVAL '30 days') AS active_30d
       FROM "Member" WHERE "guildId" = $1`,
      [guildId]
    );
    const r = rows[0];
    return { messages: Number(r.messages), voice_hours: Math.round(Number(r.voice_minutes) / 6) / 10, active_30d: Number(r.active_30d) };
  } catch (err) {
    console.error("discord activité (table Member du bot) :", err.message);
    return null;
  }
}

// fetch + JSON, avec un message d'erreur lisible qui ne contient jamais l'URL complète (donc jamais de token)
export async function getJSON(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    const body = typeof data === "string" ? data : JSON.stringify(data);
    throw new Error(`${new URL(url).host} a répondu ${res.status} : ${body.slice(0, 300)}`);
  }
  return data;
}
