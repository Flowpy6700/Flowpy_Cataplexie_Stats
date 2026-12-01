CREATE TABLE IF NOT EXISTS snapshots (
  platform TEXT NOT NULL,
  metric   TEXT NOT NULL,
  value    REAL NOT NULL,
  ts       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_snapshots ON snapshots (platform, metric, ts);
CREATE INDEX IF NOT EXISTS idx_snapshots_ts ON snapshots (ts);

-- Tokens renouvelés automatiquement, état de chaque plateforme, petits caches
CREATE TABLE IF NOT EXISTS kv (
  k       TEXT PRIMARY KEY,
  v       TEXT NOT NULL,
  updated INTEGER NOT NULL
);
