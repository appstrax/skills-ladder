-- Learners ask for a career stage to be signed off; an admin approves or declines. One row per
-- request, like enrolment requests: the latest row per learner and stage is the current one, and
-- earlier decided rows are its history. An approval adds the stage to learner_signoffs.
CREATE TABLE stage_signoff_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  path_id VARCHAR(64) NOT NULL,
  stage_id VARCHAR(128) NOT NULL,
  -- Copied when asked, so the queue still names a stage an admin has since removed.
  stage_title VARCHAR(120) NOT NULL,
  requested_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('pending', 'approved', 'declined') NOT NULL DEFAULT 'pending',
  decided_by BIGINT UNSIGNED NULL,
  decided_at DATETIME(3) NULL,
  decision_note VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY stage_signoff_requests_learner_idx (user_id, stage_id, id),
  KEY stage_signoff_requests_status_idx (status, requested_at),
  CONSTRAINT stage_signoff_requests_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT stage_signoff_requests_decided_by_fk FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE stage_signoff_requests;
