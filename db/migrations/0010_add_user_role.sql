-- Who may use the admin pages and API. Everyone starts as an employee; admins are granted with
-- `npm run admin:grant -- <email>`.
ALTER TABLE users
  ADD COLUMN role ENUM('employee', 'admin') NOT NULL DEFAULT 'employee' AFTER email;

-- Rollback: ALTER TABLE users DROP COLUMN role;
