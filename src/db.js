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
    `SELECT platform, metric, (ts / $1) * $1 AS t, MAX(value) AS v
     FROM mediakit_snapshots WHERE ts >= $2
     GROUP BY platform, metric, t ORDER BY t`,
    [bucket, since]
  );
  return rows.map((r) => ({ platform: r.platform, metric: r.metric, t: Number(r.t), v: Number(r.v) }));
}

// Moyenne et maximum de chaque métrique sur la période (ex. pic de membres en ligne)
export async function aggregates(since) {
  const { rows } = await q(
    `SELECT platform, metric, AVG(value) AS avg, MAX(value) AS max
     FROM mediakit_snapshots WHERE ts >= $1 GROUP BY platform, metric`,
    [since]
  );
  return rows.map((r) => ({ platform: r.platform, metric: r.metric, avg: Number(r.avg), max: Number(r.max) }));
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
