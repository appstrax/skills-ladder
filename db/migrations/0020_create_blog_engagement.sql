-- Upvotes and comments on blogs, shared by everyone. A comment keeps the level and path its writer
-- had when they wrote it. Replies go one level deep (parent_id points at a top-level comment);
-- deleting a comment removes its replies and likes, and deleting a blog removes all of it.
CREATE TABLE blog_likes (
  blog_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (blog_id, user_id),
  KEY blog_likes_user_idx (user_id),
  CONSTRAINT blog_likes_blog_id_fk FOREIGN KEY (blog_id) REFERENCES blogs (id) ON DELETE CASCADE,
  CONSTRAINT blog_likes_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE blog_comments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blog_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED NULL,
  body VARCHAR(1000) NOT NULL,
  author_level SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  author_path VARCHAR(80) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  edited_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY blog_comments_blog_idx (blog_id, created_at),
  KEY blog_comments_user_idx (user_id),
  KEY blog_comments_parent_idx (parent_id),
  CONSTRAINT blog_comments_blog_id_fk FOREIGN KEY (blog_id) REFERENCES blogs (id) ON DELETE CASCADE,
  CONSTRAINT blog_comments_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT blog_comments_parent_id_fk FOREIGN KEY (parent_id) REFERENCES blog_comments (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE blog_comment_likes (
  comment_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (comment_id, user_id),
  KEY blog_comment_likes_user_idx (user_id),
  CONSTRAINT blog_comment_likes_comment_id_fk FOREIGN KEY (comment_id) REFERENCES blog_comments (id) ON DELETE CASCADE,
  CONSTRAINT blog_comment_likes_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Rollback: DROP TABLE blog_comment_likes; DROP TABLE blog_comments; DROP TABLE blog_likes;
