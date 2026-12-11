-- Blogs written on the community page. `body` is the plain text (for the feed and search);
-- `html` is the cleaned formatted post. level and author_path are what the writer was when they
-- posted, like the other community posts, so the byline does not change later.
CREATE TABLE blogs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  html MEDIUMTEXT NOT NULL,
  tags JSON NOT NULL,
  author_level SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  author_path VARCHAR(80) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  edited_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY blogs_created_idx (created_at),
  KEY blogs_user_idx (user_id),
  CONSTRAINT blogs_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE blogs;
