-- Questions sent to a colleague, optionally about one of their builds.
CREATE TABLE mentor_questions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_user_id BIGINT UNSIGNED NOT NULL,
  to_user_id BIGINT UNSIGNED NOT NULL,
  build_id BIGINT UNSIGNED NULL,
  subject VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  answer TEXT NULL,
  answered_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY mentor_questions_to_user_idx (to_user_id, answered_at),
  KEY mentor_questions_from_user_idx (from_user_id),
  CONSTRAINT mentor_questions_from_user_id_fk FOREIGN KEY (from_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT mentor_questions_to_user_id_fk FOREIGN KEY (to_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT mentor_questions_build_id_fk FOREIGN KEY (build_id) REFERENCES builds (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE mentor_questions;
