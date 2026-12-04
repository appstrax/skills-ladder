-- One-time setup for LOCAL development only. Not a migration.
-- Creates the development and test databases and one app user limited to those two databases.
--
-- Run it yourself as a MySQL admin, passing the new user's password on the command line so it is
-- never stored in this file (replace CHOOSE_A_STRONG_PASSWORD, and keep a leading space so shells
-- with HISTCONTROL=ignorespace skip it):
--
--    mysql -u root -p --init-command="SET @app_pw = 'CHOOSE_A_STRONG_PASSWORD'" < db/setup/local-dev.sql
--
-- Then put DB_USER=skills_ladder_app and DB_PASSWORD=<that password> in .env.
-- Re-running is safe: it only resets that user's password.

CREATE DATABASE IF NOT EXISTS skills_ladder
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS skills_ladder_test
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CREATE USER cannot take a variable, so build the statement and run it.
SET @create_user = CONCAT(
  'CREATE USER IF NOT EXISTS ''skills_ladder_app''@''localhost'' IDENTIFIED BY ', QUOTE(@app_pw)
);
PREPARE stmt FROM @create_user;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @set_pw = CONCAT(
  'ALTER USER ''skills_ladder_app''@''localhost'' IDENTIFIED BY ', QUOTE(@app_pw)
);
PREPARE stmt FROM @set_pw;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

GRANT ALL PRIVILEGES ON skills_ladder.* TO 'skills_ladder_app'@'localhost';
GRANT ALL PRIVILEGES ON skills_ladder_test.* TO 'skills_ladder_app'@'localhost';

-- Rollback (as admin):
--   DROP USER 'skills_ladder_app'@'localhost';
--   DROP DATABASE skills_ladder;
--   DROP DATABASE skills_ladder_test;
