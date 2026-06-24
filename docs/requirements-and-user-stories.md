# smrtE Testing Engine Requirements and User Stories

## Operational Requirements

- Persist all products, features, test categories, prompt templates, releases, campaigns, schedules, missions, assignments, submissions, defects, attachments, gamification settings, scores, and audit logs in PostgreSQL.
- Keep login out of scope for the MVP; users select an admin or tester context in the UI.
- Support Markdown sync from `testing-engine/` into the database.
- Generate deterministic missions from stored requirements and prompt templates.
- Store uploaded evidence metadata in Postgres and local file storage for development.
- Support Azure Container Apps deployment with Azure Database for PostgreSQL.

## Tester User Stories

1. As a tester, I can select my name and an assigned date so I only see my missions.
2. As a tester, I can accept or skip a mission, and that status is saved.
3. As a tester, I can submit pass, fail, blocked, or unclear results with device, browser/app version, environment, steps completed, actual result, expected result, evidence, notes, severity, reproduction confidence, difficulty, clarity, UX confusion, scenario quality, and suggested improvement.
4. As a tester, I can see my points, rank, streak, badges, accepted/rejected bugs, pending reviews, quality score, and next badge progress.
5. As a tester, I only receive bug-related points after admin approval.

## Admin User Stories

1. As an admin, I can sync Markdown definitions into the database.
2. As an admin, I can create and edit products, features, test categories, and prompt templates.
3. As an admin, I can mark features as active, focus, stable, low-priority, paused, or retired.
4. As an admin, I can configure releases, focus features, assignment rules, tester availability, campaigns, and schedules.
5. As an admin, I can generate assignments for a release or campaign.
6. As an admin, I can review failed/blocked submissions, approve or reject bug points, and add issue links or private quality notes.
7. As an admin, I can tune gamification point values and disable gamification.
8. As an admin, I can view persisted dashboards for coverage, quality, engagement, and release readiness.

## Scheduled Assignment Stories

1. As the scheduler, I can find active schedules and generate assignments into Postgres.
2. As the scheduler, I avoid retired and paused features during recurring generation.
3. As the scheduler, I prioritize release focus, changed features, regression features, risk, tester availability, platform, skill, and coverage gaps.
4. As the Azure deployment, the same scheduler command can run as a Container Apps scheduled job.

## Acceptance Criteria

- A fresh database can be migrated and seeded from Markdown.
- Tester flow persists assignment status and submissions.
- Failed or blocked submissions create defect review records.
- Admin approval changes defect status and tester points.
- Campaign creation generates persisted assignments.
- Scheduler command writes persisted assignments and schedule audit logs.
- Browser validation captures tester, admin, scheduler/dashboard, and mobile screenshots.
