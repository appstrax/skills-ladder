-- One colleague suggesting another become a mentor for a path or topic.
CREATE TABLE mentor_recommendations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_user_id BIGINT UNSIGNED NOT NULL,
  to_user_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('path', 'topic') NOT NULL,
  area VARCHAR(80) NOT NULL,
  note VARCHAR(280) NOT NULL DEFAULT '',
  status ENUM('open', 'accepted', 'dismissed') NOT NULL DEFAULT 'open',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY mentor_recommendations_to_user_idx (to_user_id, status),
  CONSTRAINT mentor_recommendations_from_user_id_fk FOREIGN KEY (from_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT mentor_recommendations_to_user_id_fk FOREIGN KEY (to_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE mentor_recommendations;
