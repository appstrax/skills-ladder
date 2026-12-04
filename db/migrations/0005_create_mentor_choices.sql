-- A mentee choosing a mentor. The application keeps at most one active (pending or accepted) path
-- choice and three active topic choices per mentee; ended and declined rows are kept as history.
CREATE TABLE mentor_choices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  mentee_id BIGINT UNSIGNED NOT NULL,
  mentor_profile_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('path', 'topic') NOT NULL,
  status ENUM('pending', 'accepted', 'declined', 'ended') NOT NULL DEFAULT 'pending',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY mentor_choices_mentee_status_idx (mentee_id, status),
  KEY mentor_choices_profile_status_idx (mentor_profile_id, status),
  CONSTRAINT mentor_choices_mentee_id_fk FOREIGN KEY (mentee_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT mentor_choices_mentor_profile_id_fk FOREIGN KEY (mentor_profile_id) REFERENCES mentor_profiles (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE mentor_choices;
