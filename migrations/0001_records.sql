-- One independently versioned row per routine or session. Snapshots keep history readable.
CREATE TABLE records (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 1,
  body TEXT NOT NULL CHECK (json_valid(body))
);
-- Starting the same routine on two devices must yield only one active session.
CREATE UNIQUE INDEX one_active_session ON records (json_extract(body, '$.kind'))
WHERE id LIKE 'session:%' AND json_extract(body, '$.finished') IS NULL;
