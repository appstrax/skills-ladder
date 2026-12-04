-- People who offer to mentor. kind 'path' means area is a career path id (platform-engineering);
-- kind 'topic' means area is a topic name (Kubernetes). One person can mentor several areas.
CREATE TABLE mentor_profiles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('path', 'topic') NOT NULL,
  area VARCHAR(80) NOT NULL,
  bio VARCHAR(280) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY mentor_profiles_user_kind_area_unique (user_id, kind, area),
  KEY mentor_profiles_kind_area_idx (kind, area),
  CONSTRAINT mentor_profiles_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE mentor_profiles;
