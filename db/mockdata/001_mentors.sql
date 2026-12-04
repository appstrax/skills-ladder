-- Mock mentors and builds for local development. Made-up people only.
-- Their password hash is not a real hash, so nobody can sign in as them.
-- Run with `npm run db:mockdata`; remove with `npm run db:mockdata:clear`.

INSERT INTO users (first_name, last_name, username, email, password_hash) VALUES
  ('Johan', 'Pretorius', 'mock_johan', 'johan@mockdata.test', '!mockdata-no-login'),
  ('Thabo', 'Nkosi', 'mock_thabo', 'thabo@mockdata.test', '!mockdata-no-login'),
  ('Sipho', 'Ndlovu', 'mock_sipho', 'sipho@mockdata.test', '!mockdata-no-login'),
  ('Amahle', 'Khumalo', 'mock_amahle', 'amahle@mockdata.test', '!mockdata-no-login'),
  ('Tanya', 'van Wyk', 'mock_tanya', 'tanya@mockdata.test', '!mockdata-no-login'),
  ('Naledi', 'Mokoena', 'mock_naledi', 'naledi@mockdata.test', '!mockdata-no-login'),
  ('Lerato', 'Dlamini', 'mock_lerato', 'lerato@mockdata.test', '!mockdata-no-login'),
  ('Kabelo', 'Radebe', 'mock_kabelo', 'kabelo@mockdata.test', '!mockdata-no-login'),
  ('Pieter', 'Botha', 'mock_pieter', 'pieter@mockdata.test', '!mockdata-no-login'),
  ('Zanele', 'Mthembu', 'mock_zanele', 'zanele@mockdata.test', '!mockdata-no-login');

INSERT INTO mentor_profiles (user_id, kind, area, bio)
SELECT u.id, m.kind, m.area, m.bio
  FROM (
    SELECT 'johan@mockdata.test' AS email, 'path' AS kind, 'platform-engineering' AS area,
           'Finished the Platform Engineering capstone last year. Pairs on CI pipelines and reviews rung projects every Thursday.' AS bio
    UNION ALL SELECT 'thabo@mockdata.test', 'path', 'platform-engineering',
           'Runs our internal developer platform. Good for why-is-my-build-slow and planning your next rung.'
    UNION ALL SELECT 'sipho@mockdata.test', 'path', 'cloud-operations',
           'On call for the main clusters. Teaches runbooks, alerting and staying calm in an outage.'
    UNION ALL SELECT 'amahle@mockdata.test', 'path', 'security',
           'Leads our pen-test days. Will walk you through threat models and your first CVE write-up.'
    UNION ALL SELECT 'tanya@mockdata.test', 'path', 'solutions-architecture',
           'Designs client systems from first call to handover. Shares her diagrams and the mistakes behind them.'
    UNION ALL SELECT 'naledi@mockdata.test', 'path', 'customer-rollout',
           'Has shipped twelve client rollouts. Helps with workshops, training plans and tricky stakeholders.'
    UNION ALL SELECT 'lerato@mockdata.test', 'topic', 'Kubernetes',
           'Explains pods, probes and Helm charts with drawings. Bring your broken manifest.'
    UNION ALL SELECT 'kabelo@mockdata.test', 'topic', 'Threat modelling',
           'Ran the OWASP Top 10 hands-on course. Happy to review your model before you share it.'
    UNION ALL SELECT 'pieter@mockdata.test', 'topic', 'Terraform',
           'Wrote most of our modules. Ask about state, workspaces and how not to delete prod.'
    UNION ALL SELECT 'zanele@mockdata.test', 'topic', 'Code Capsules',
           'Works on the Code Capsules team. Knows every deploy error message by heart.'
  ) AS m
  JOIN users u ON u.email = m.email;

INSERT INTO builds (user_id, title, context, created_at)
SELECT u.id, b.title, b.context, NOW(3) - INTERVAL b.days_ago DAY
  FROM (
    SELECT 'johan@mockdata.test' AS email, 'Self-healing deploy pipeline' AS title, 'Daily challenge' AS context, 1 AS days_ago
    UNION ALL SELECT 'sipho@mockdata.test', 'Alert-to-runbook Slack bot', 'Cloud Operations rung 4', 3
    UNION ALL SELECT 'amahle@mockdata.test', 'OWASP scan on every pull request', 'Security rung 5', 5
    UNION ALL SELECT 'naledi@mockdata.test', 'Client rollout checklist app', 'Customer Rollout rung 3', 8
  ) AS b
  JOIN users u ON u.email = b.email;
