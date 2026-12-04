-- Usernames chosen at sign up. Stored lowercase by the application and unique. The column is
-- nullable so accounts created before usernames existed keep working (MySQL allows many NULLs
-- in a unique index). New sign ups always set one.
ALTER TABLE users
  ADD COLUMN username VARCHAR(20) NULL AFTER last_name,
  ADD UNIQUE KEY users_username_unique (username);

-- Rollback: ALTER TABLE users DROP INDEX users_username_unique, DROP COLUMN username;
