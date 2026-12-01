export const now = () => Math.floor(Date.now() / 1000);

export async function kvGet(env, k) {
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first();
  return row ? JSON.parse(row.v) : null;
}

export async function kvSet(env, k, v) {
  await env.DB.prepare(
    "INSERT INTO kv (k, v, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated"
  ).bind(k, JSON.stringify(v), now()).run();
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
