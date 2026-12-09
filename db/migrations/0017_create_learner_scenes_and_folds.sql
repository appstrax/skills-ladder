-- My Path state that used to live in each browser, so it is the same on every device.

-- Path tree scenes waiting to play: a verified course ('course', its id) or a finished rung
-- ('rung', '<path id>:<rung index>'). A row is deleted once its scene has played anywhere.
CREATE TABLE learner_celebrations (
  user_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('course', 'rung') NOT NULL,
  item_key VARCHAR(128) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, kind, item_key),
  CONSTRAINT learner_celebrations_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- The rungs a learner has folded on a path, as a JSON array of rung indexes. No row means the
-- learner hasn't folded anything there yet, so finished rungs start folded.
CREATE TABLE learner_folded_rungs (
  user_id BIGINT UNSIGNED NOT NULL,
  path_id VARCHAR(64) NOT NULL,
  rungs JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, path_id),
  CONSTRAINT learner_folded_rungs_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE learner_folded_rungs, learner_celebrations;
