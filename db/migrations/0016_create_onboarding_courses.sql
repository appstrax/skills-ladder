-- Company onboarding courses, moved from the code to the database so admins can add, edit and
-- archive them, and the proof learners send for them, which admins review. An empty course table
-- is filled with the default four by `npm run db:migrate`, with the ids learners' completions
-- (learner_company_courses) already use.

-- steps is the course's ordered list of {id, title, instructions, expected, proof}.
CREATE TABLE onboarding_courses (
  id VARCHAR(64) NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  icon VARCHAR(20) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  minutes SMALLINT UNSIGNED NOT NULL,
  steps JSON NOT NULL,
  archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY onboarding_courses_position_idx (position)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Proof for every step of a course, sent together and reviewed as one. A new row each time it's
-- sent, so earlier reviews stay on record. Verifying adds the course to learner_company_courses.
CREATE TABLE onboarding_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME(3) NULL,
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY onboarding_submissions_learner_idx (user_id, course_id, id),
  KEY onboarding_submissions_status_idx (status, submitted_at),
  CONSTRAINT onboarding_submissions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT onboarding_submissions_reviewed_by_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- One row per step. The step's title and expected result are copied, so the review shows what
-- was asked even after an admin edits the course.
CREATE TABLE onboarding_proofs (
  submission_id BIGINT UNSIGNED NOT NULL,
  step_id VARCHAR(64) NOT NULL,
  sort TINYINT UNSIGNED NOT NULL,
  step_title VARCHAR(120) NOT NULL,
  expected VARCHAR(500) NOT NULL,
  kind ENUM('confirm', 'link', 'screenshot') NOT NULL,
  url VARCHAR(2000) NULL,
  file_name VARCHAR(255) NULL,
  file_type VARCHAR(40) NULL,
  PRIMARY KEY (submission_id, step_id),
  CONSTRAINT onboarding_proofs_submission_fk FOREIGN KEY (submission_id) REFERENCES onboarding_submissions (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Screenshot bytes, kept apart so listing proof never loads them.
CREATE TABLE onboarding_proof_files (
  submission_id BIGINT UNSIGNED NOT NULL,
  step_id VARCHAR(64) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  PRIMARY KEY (submission_id, step_id),
  CONSTRAINT onboarding_proof_files_proof_fk FOREIGN KEY (submission_id, step_id)
    REFERENCES onboarding_proofs (submission_id, step_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Finishing onboarding is for good: a course sent back or added later doesn't lock the path again.
ALTER TABLE learner_profiles
  ADD COLUMN company_onboarded TINYINT(1) NOT NULL DEFAULT 0 AFTER onboarded;

-- Learners who already finished the four courses that existed until now.
UPDATE learner_profiles p
   SET p.company_onboarded = 1
 WHERE (
   SELECT COUNT(*)
     FROM learner_company_courses c
    WHERE c.user_id = p.user_id
      AND c.course_id IN ('time-tracker', 'code-capsules', 'cadence', 'appstrax-policy')
 ) = 4;

-- Rollback: ALTER TABLE learner_profiles DROP COLUMN company_onboarded;
--   DROP TABLE onboarding_proof_files, onboarding_proofs, onboarding_submissions,
--   onboarding_courses;
