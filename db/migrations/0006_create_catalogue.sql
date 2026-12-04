-- The course catalogue and career path ladders, moved from the browser so admin changes reach
-- every learner and the API knows each course's price and XP. An empty catalogue is filled from
-- the default data by `npm run db:migrate`.

CREATE TABLE course_categories (
  id VARCHAR(64) NOT NULL,
  name VARCHAR(80) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY course_categories_name_unique (name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE courses (
  id VARCHAR(128) NOT NULL,
  title VARCHAR(300) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  weight TINYINT UNSIGNED NOT NULL,
  provider VARCHAR(120) NOT NULL DEFAULT '',
  link VARCHAR(2000) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  price INT UNSIGNED NOT NULL DEFAULT 0,
  hours VARCHAR(20) NOT NULL,
  lessons SMALLINT UNSIGNED NOT NULL,
  certificate TINYINT(1) NOT NULL DEFAULT 0,
  archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT courses_category_fk FOREIGN KEY (category_id) REFERENCES course_categories (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- roles and people are short display-only lists (job titles, placeholder initials per rung).
CREATE TABLE career_paths (
  id VARCHAR(64) NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  short VARCHAR(4) NOT NULL,
  icon VARCHAR(20) NOT NULL,
  blurb VARCHAR(500) NOT NULL,
  roles JSON NOT NULL,
  people JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE path_categories (
  path_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (path_id, category_id),
  CONSTRAINT path_categories_path_fk FOREIGN KEY (path_id) REFERENCES career_paths (id) ON DELETE CASCADE,
  CONSTRAINT path_categories_category_fk FOREIGN KEY (category_id) REFERENCES course_categories (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rungs in ladder order (position 0 is the first rung).
CREATE TABLE path_rungs (
  path_id VARCHAR(64) NOT NULL,
  position TINYINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  tagline VARCHAR(200) NOT NULL,
  PRIMARY KEY (path_id, position),
  CONSTRAINT path_rungs_path_fk FOREIGN KEY (path_id) REFERENCES career_paths (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Which courses sit on which rung, in order. A course is on a path at most once.
CREATE TABLE path_rung_courses (
  path_id VARCHAR(64) NOT NULL,
  rung_position TINYINT UNSIGNED NOT NULL,
  sort SMALLINT UNSIGNED NOT NULL,
  course_id VARCHAR(128) NOT NULL,
  PRIMARY KEY (path_id, course_id),
  KEY path_rung_courses_order_idx (path_id, rung_position, sort),
  CONSTRAINT path_rung_courses_rung_fk FOREIGN KEY (path_id, rung_position)
    REFERENCES path_rungs (path_id, position) ON DELETE CASCADE,
  CONSTRAINT path_rung_courses_course_fk FOREIGN KEY (course_id) REFERENCES courses (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Career stages, reached after a rung.
CREATE TABLE path_milestones (
  id VARCHAR(128) NOT NULL,
  path_id VARCHAR(64) NOT NULL,
  title VARCHAR(120) NOT NULL,
  after_rung TINYINT UNSIGNED NOT NULL,
  xp INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY path_milestones_path_idx (path_id, after_rung),
  CONSTRAINT path_milestones_path_fk FOREIGN KEY (path_id) REFERENCES career_paths (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE path_milestones, path_rung_courses, path_rungs, path_categories,
--   career_paths, courses, course_categories;
