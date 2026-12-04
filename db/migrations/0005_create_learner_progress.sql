-- Learner progress, moved from each browser to the database so admins can review it and their
-- decisions reach the learner. Course and path ids refer to the client catalogue (not stored here
-- yet), so they are plain strings. Every row belongs to an account and goes with it.

-- One row per learner: onboarding choices and XP earned outside verified courses.
CREATE TABLE learner_profiles (
  user_id BIGINT UNSIGNED NOT NULL,
  personality_code CHAR(4) NULL,
  personality_close_code CHAR(4) NULL,
  character_id VARCHAR(64) NULL,
  path_id VARCHAR(64) NULL,
  path_chosen TINYINT(1) NOT NULL DEFAULT 0,
  onboarded TINYINT(1) NOT NULL DEFAULT 0,
  bonus_xp INT UNSIGNED NOT NULL DEFAULT 0,
  daily_done_on DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT learner_profiles_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Company onboarding courses the learner has finished.
CREATE TABLE learner_company_courses (
  user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  done_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, course_id),
  CONSTRAINT learner_company_courses_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Career stages signed off for the learner.
CREATE TABLE learner_signoffs (
  user_id BIGINT UNSIGNED NOT NULL,
  milestone_id VARCHAR(128) NOT NULL,
  signed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, milestone_id),
  CONSTRAINT learner_signoffs_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Paths that already got their placeholder starting progress, so it is only added once.
CREATE TABLE learner_seeded_paths (
  user_id BIGINT UNSIGNED NOT NULL,
  path_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (user_id, path_id),
  CONSTRAINT learner_seeded_paths_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- A learner's record of one career-path course. Kept when the course leaves a path.
CREATE TABLE course_records (
  user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(128) NOT NULL,
  title VARCHAR(300) NOT NULL,
  xp INT UNSIGNED NOT NULL,
  progress TINYINT UNSIGNED NOT NULL DEFAULT 0,
  finished_on DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, course_id),
  CONSTRAINT course_records_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Requests to enrol on a course. One row per request, so earlier decisions stay on record; the
-- latest row per learner and course is the current one.
CREATE TABLE enrolment_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(128) NOT NULL,
  course_title VARCHAR(300) NOT NULL,
  course_xp INT UNSIGNED NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  preferred_start VARCHAR(60) NOT NULL,
  requested_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('pending', 'approved', 'denied') NOT NULL DEFAULT 'pending',
  decided_by BIGINT UNSIGNED NULL,
  decided_at DATETIME(3) NULL,
  decision_note VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY enrolment_requests_learner_idx (user_id, course_id, id),
  KEY enrolment_requests_status_idx (status, requested_at),
  CONSTRAINT enrolment_requests_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT enrolment_requests_decided_by_fk FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Claims to have finished a course, with proof. One row per submission, like requests.
CREATE TABLE course_completions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(128) NOT NULL,
  proof_kind ENUM('link', 'file') NOT NULL,
  proof_url VARCHAR(2000) NULL,
  proof_name VARCHAR(255) NULL,
  proof_type VARCHAR(40) NULL,
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME(3) NULL,
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY course_completions_learner_idx (user_id, course_id, id),
  KEY course_completions_status_idx (status, submitted_at),
  CONSTRAINT course_completions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT course_completions_reviewed_by_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Uploaded certificates, kept apart so listing completions never loads file bytes.
CREATE TABLE certificate_files (
  completion_id BIGINT UNSIGNED NOT NULL,
  data MEDIUMBLOB NOT NULL,
  PRIMARY KEY (completion_id),
  CONSTRAINT certificate_files_completion_fk FOREIGN KEY (completion_id) REFERENCES course_completions (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE certificate_files, course_completions, enrolment_requests, course_records,
--   learner_seeded_paths, learner_signoffs, learner_company_courses, learner_profiles;
