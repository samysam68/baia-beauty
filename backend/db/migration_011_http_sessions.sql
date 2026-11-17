-- Sessions PHP stockées en base (utilisées par Symfony PdoSessionHandler)
CREATE TABLE IF NOT EXISTS http_sessions (
  sess_id       VARBINARY(128) NOT NULL PRIMARY KEY,
  sess_data     MEDIUMBLOB NOT NULL,
  sess_lifetime INT UNSIGNED NOT NULL,
  sess_time     INT UNSIGNED NOT NULL,
  INDEX http_sessions_lifetime_idx (sess_lifetime)
) ENGINE = InnoDB COLLATE utf8mb4_bin;
