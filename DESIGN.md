Build Specification: smrtE Managed Recurring Testing Engine

Product Name

smrtE Managed Recurring Testing Engine

Short name: smrtE Testing Engine

This is a web-based system for managing recurring human testing across multiple products in the smrtE suite. The goal is to increase tester engagement, improve feature coverage, reduce escaped defects, and make release testing more systematic.

---

1. Core Problem

smrtE releases frequently. Manual testers, internal users, and selected customer testers need a structured but dynamic way to test different products, features, and scenarios.

The system should:

- Support multiple smrtE products.
- Break each product into features.
- Break each feature into test categories.
- Generate randomized AI-assisted testing missions.
- Assign tests to testers daily, weekly, or after each release.
- Highlight features that need more attention for a specific release.
- Reduce or disable testing for stable/retired features.
- Collect structured tester feedback.
- Analyze coverage, defects, engagement, and risk.
- Allow new tests and requirements to be added through Markdown files in the repo.

---

2. Main User Roles

Admin

Can:

- Create and manage products.
- Create and manage features.
- Define test categories.
- Define test prompts and scenario templates.
- Set release testing focus.
- Configure assignment rules.
- Manage testers.
- Review reports.
- Export results.
- Mark features as active, focus, low-priority, paused, or retired.

Tester

Can:

- See assigned testing missions.
- Accept or skip a mission.
- Follow AI-generated testing scenario.
- Submit result: pass, fail, blocked, unclear.
- Upload screenshots, screen recordings, logs, or notes.
- Rate difficulty and clarity.
- Report defects.
- Earn engagement points or badges.

Product Manager / QA Lead

Can:

- View coverage dashboards.
- Review release readiness.
- See untested features.
- See high-risk areas.
- Review tester engagement.
- Approve or reject release testing completion.

Developer

Can:

- View defects linked to features.
- See reproduction steps.
- See tester notes and attachments.
- Link bug reports to Jira/GitHub/Linear issues.

---

3. Core Concepts

Product

A product is a major module or application in the smrtE suite.

Examples:

- smrtE Mobile App
- smrtE Web Dashboard
- smrtE Reports
- smrtE Forms
- smrtE Procore Integration
- smrtE Notifications
- smrtE Photo Gallery
- smrtE Chat Summary
- smrtE Admin Portal

Each product has:

- Name
- Description
- Owner
- Status: active, paused, retired
- Platforms: web, iOS, Android, API, integration
- Test frequency
- Features

---

Feature

A feature belongs to a product.

Example features:

- Login
- Report assignment
- Form submission
- Attachment upload
- Date picker
- Offline sync
- Push notification
- Procore OAuth
- Report filters
- User permissions

Each feature has:

- Name
- Description
- Product
- Owner
- Status: active, focus, stable, paused, retired
- Risk level: critical, high, medium, low
- Testing priority
- Last tested date
- Last release affected
- Known issues
- Tags
- Requirements
- Test cases
- AI prompt templates

---

Test Category

Each feature can have test categories:

1. Normal
   
   - Standard happy-path workflow.

2. Critical
   
   - High-risk cases that must work before release.

3. Edge
   
   - Unusual cases, boundary values, interruptions, invalid input, timing issues.

4. Low Priority
   
   - Cosmetic or low-impact testing.

Each category has:

- Weight
- Frequency
- Required tester skill level
- Whether it blocks release
- Example prompts
- Required evidence

---

4. AI-Generated Testing Missions

The system should generate randomized testing missions from predefined feature prompts.

Example:

Feature: Report Assignment
Category: Edge
AI prompt template:

“Create a realistic test scenario where a project manager assigns a report to another user, changes the due date, removes the assignee, and checks whether notifications and permissions behave correctly.”

AI should generate:

- Scenario title
- Background story
- User role
- Test data to use
- Step-by-step mission
- Expected behavior
- Questions tester must answer
- Evidence requested

Example output:

Title: “Report Assignment With Changed Due Date”

Mission:

“You are a project manager. Create a new report, assign it to another team member, set the due date to next Friday, save it, then reopen the report and change the due date to yesterday. Check if the assignee is notified correctly and whether the invalid date is accepted.”

Tester must answer:

- Did the report save correctly?
- Did the assignee receive a notification?
- Was the due date displayed correctly?
- Did anything look confusing?
- Did the app crash or freeze?
- Upload screenshot or video if failed.

---

5. Assignment Engine

The system should assign tests automatically based on:

- Product priority
- Feature risk
- Release focus
- Feature test history
- Tester availability
- Tester device/platform
- Tester skill level
- Recent coverage gaps
- Recently changed features
- Features with recent bugs
- Features marked as “needs more testing”
- Randomization to avoid repetitive testing

Assignment modes:

Daily Recurring Testing

Admin defines:

- Number of tests per tester per day
- Products included
- Categories included
- Assignment time
- Tester groups

Release-Based Testing

Admin creates a release, for example:

Release: smrtE v2.7.1

Admin selects:

- Changed features
- Focus features
- Regression features
- Required critical tests
- Optional exploratory tests

The system assigns test missions after release deployment.

Manual Campaign

Admin creates a campaign:

“Test all report filters before customer demo.”

Campaign includes:

- Products
- Features
- Test categories
- Testers
- Deadline

---

6. Feature Focus and De-Prioritization

Admin should be able to mark each feature as:

Focus

Feature receives more testing weight.

Use when:

- Recently changed
- New feature
- Customer complained
- Recent bug
- High business impact

Normal

Feature receives standard testing.

Stable

Feature receives reduced recurring testing.

Paused

No new test assignments unless manually selected.

Retired

Hidden from normal testing, preserved for historical reporting.

---

7. Tester Engagement

The system should include lightweight gamification:

- Daily testing streak
- Points per completed test
- Bonus for finding valid bugs
- Bonus for high-quality reproduction steps
- Badge for testing critical features
- Leaderboard by week/month
- Recognition for best bug report

Avoid encouraging testers to report fake bugs. Points for bugs should only count after admin validation.

Tester dashboard should show:

- Assigned missions
- Completed missions
- Points
- Streak
- Badges
- Pending reviews
- Feedback quality score

---

8. Tester Submission Form

Each assigned test should collect:

- Pass / Fail / Blocked / Unclear
- Time spent
- Device
- Browser/app version
- Environment
- Steps completed
- Actual result
- Expected result
- Screenshot/video upload
- Notes
- Severity if failed
- Reproduction confidence
- Suggested improvement
- UX confusion rating
- AI scenario quality rating

For failed tests, require:

- Reproduction steps
- What happened
- What should have happened
- Evidence upload if possible

---

9. Reporting Dashboard

Admin dashboard should show:

Coverage

- Products tested this week
- Features tested this week
- Features not tested recently
- Critical features not tested
- Release coverage percentage
- Category coverage: normal, critical, edge, low priority

Quality

- Failed test rate
- Defects by product
- Defects by feature
- Defects by severity
- Reopened defects
- Repeated failures
- Top unstable features

Engagement

- Active testers
- Completion rate
- Average time per test
- Skipped assignments
- Best testers
- Low-engagement testers

Release Readiness

For each release:

- Required tests completed
- Critical tests passed
- Open blockers
- Untested focus features
- Release confidence score

---

10. Markdown-Based Test Definition

The system must support adding products, features, requirements, and test prompts using Markdown files in the repository.

Suggested folder structure:

/testing-engine/
  products/
    smrte-mobile.md
    smrte-web-dashboard.md
    smrte-reports.md
    smrte-procore-integration.md
  features/
    reports/
      report-assignment.md
      report-filters.md
      report-attachments.md
    forms/
      form-submission.md
      form-date-fields.md
      form-permissions.md
  releases/
    2026-06-16-release.md

Example product Markdown:

# Product: smrtE Mobile App

id: smrte-mobile
status: active
owner: QA Lead
platforms: Android, iOS
default_test_frequency: daily

## Description

The smrtE mobile app is used by field workers, project managers, and customers to manage reports, forms, photos, and notifications.

## Features

- login
- report-assignment
- form-submission
- attachment-upload
- push-notification

Example feature Markdown:

# Feature: Report Assignment

id: report-assignment
product: smrte-mobile
status: focus
risk: critical
owner: Reports Team
tags: reports, permissions, notifications

## Description

Users can assign reports to other users and track responsibility.

## Requirements

- A report can be assigned to one or more users.
- Assigned users should receive notification.
- Only authorized users can assign reports.
- Due dates should be saved correctly.
- Assignment changes should be visible in report history.

## Test Categories

### Critical

weight: 5
blocks_release: true
required_evidence: screenshot

Prompt:

Create a scenario where an authorized user assigns a report to another user and verifies notification, permissions, and report history.

Expected checks:

- Assignment is saved.
- Assigned user can see the report.
- Notification is generated.
- Unauthorized users cannot change assignment.

### Normal

weight: 3
blocks_release: false

Prompt:

Create a normal happy-path scenario for assigning a report to a team member.

### Edge

weight: 4
blocks_release: false

Prompt:

Create an edge-case scenario involving changing assignees, invalid due dates, duplicate assignment, or poor network connection.

### Low Priority

weight: 1
blocks_release: false

Prompt:

Create a scenario focused on labels, visual layout, helper text, and usability of the assignment screen.

Example release Markdown:

# Release: smrtE 2.7.1

id: release-2026-06-16
date: 2026-06-16
environment: beta
status: testing

## Changed Features

- report-assignment
- form-date-fields
- attachment-upload

## Focus Features

- report-assignment
- form-date-fields

## Required Regression

- login
- permissions
- notifications
- report-filters

## Testing Rules

minimum_testers: 5
critical_tests_required: true
edge_tests_required: true
daily_assignment_count: 3
deadline: 2026-06-18

---

11. AI Prompt Generation Rules

The AI should not invent product behavior outside the Markdown requirements.

AI-generated scenarios must:

- Reference the selected product.
- Reference the selected feature.
- Respect the selected category.
- Use realistic smrtE user roles.
- Include expected behavior from requirements.
- Randomize test data.
- Include edge conditions when category is edge.
- Include required evidence instructions.
- Avoid destructive production actions unless environment is marked safe.
- Clearly state whether the tester should use beta, staging, or production.

---

12. Suggested Data Model

Core tables:

- users
- tester_profiles
- products
- features
- requirements
- test_categories
- test_prompt_templates
- generated_test_missions
- test_assignments
- test_submissions
- releases
- release_features
- campaigns
- attachments
- defects
- tester_scores
- audit_logs

Important relationships:

- Product has many features.
- Feature has many requirements.
- Feature has many test categories.
- Test category has many prompt templates.
- Release has many focus features.
- Assignment belongs to tester and generated mission.
- Submission belongs to assignment.
- Defect can be linked to submission, feature, release, and external issue.

---

13. Integrations

Initial integrations:

- GitHub repo Markdown sync
- Jira or Linear issue creation
- Sentry link for crashes
- Slack or Teams notifications
- Firebase App Distribution / TestFlight / Google Play testing links

Optional later:

- GitHub Actions release trigger
- AI summary of failed tests
- AI duplicate bug detection
- AI release readiness summary
- Browser/session recording integration

---

14. Main Workflows

Admin Adds a New Product

1. Admin creates Markdown file or uses UI.
2. System validates format.
3. Product appears in admin dashboard.
4. Admin adds features.
5. Admin defines default testing frequency.

Admin Adds a Feature

1. Admin creates feature Markdown.
2. Adds requirements.
3. Adds test categories.
4. Adds AI prompt templates.
5. Marks feature status and risk.
6. Feature becomes eligible for assignment.

Daily Testing

1. Scheduler runs daily.
2. Assignment engine selects features.
3. AI generates missions.
4. Testers receive assignments.
5. Testers submit results.
6. Admin reviews failures.
7. Dashboard updates coverage.

Release Testing

1. Admin creates release.
2. Admin selects changed and focus features.
3. System generates release test plan.
4. Assignments go to testers.
5. Critical tests must pass.
6. Release readiness score is calculated.

---

15. Release Readiness Score

Calculate based on:

- Critical test completion
- Critical pass rate
- Focus feature coverage
- Open blocker count
- Number of failed tests
- Tester confidence
- Recent defect history
- Untested changed features

Example:

Release Readiness Score = 86/100

Status:
Ready with caution

Reason:
- All critical tests completed.
- One medium issue found in attachment upload.
- Report assignment passed 8/8 tests.
- Form date fields passed 4/6 tests.

---

16. MVP Scope

Build MVP with:

- Product management
- Feature management
- Markdown import
- Test category setup
- AI scenario generation
- Tester assignment
- Tester submission form
- Release focus features
- Basic dashboards
- CSV export
- Jira/Linear link field, manual first

Do not overbuild in MVP.

---

17. Future Enhancements

Later add:

- Full Jira/Linear API integration
- GitHub Actions release trigger
- AI duplicate bug detection
- AI bug severity prediction
- AI-generated regression recommendations
- Tester gamification
- Slack/Teams bot
- Mobile tester app
- Session replay integration
- Auto-prioritized test assignment using historical defect risk

---

18. Success Metrics

The system is successful if it improves:

- Feature test coverage
- Tester participation
- Release confidence
- Number of bugs found before production
- Reduction in escaped defects
- Faster QA cycle
- Better defect reproduction quality
- Better visibility into risky features

Key metrics:

- Percentage of active features tested in last 7 days
- Percentage of release focus features tested
- Critical test pass rate
- Escaped defects per release
- Tester completion rate
- Average quality score of bug reports
- Repeated failures by feature
- Time from defect discovery to triage

---

19. Build Style

The app should be:

- Simple
- Fast
- Admin-friendly
- Tester-friendly
- Mobile-responsive
- Focused on recurring testing
- Easy to update through Markdown
- Designed for frequent releases

The system should feel like a managed QA mission engine, not just a test-case database.

---

20. One-Sentence Product Vision

smrtE Managed Recurring Testing Engine helps the smrtE team continuously assign, randomize, track, and analyze human testing across all smrtE products so every release has measurable feature coverage and fewer escaped defects.

# 21. Gamification and Leaderboards

The system should include a gamification layer to increase tester engagement without encouraging low-quality or fake bug reports.

## Tester Points

Testers earn points for:

- Completing assigned tests
- Completing critical tests
- Completing edge-case tests
- Submitting high-quality notes
- Uploading useful screenshots/videos
- Finding valid defects confirmed by admin
- Completing tests before deadline
- Maintaining testing streaks

Points should not be awarded automatically for every failed test. Bug-related points should only count after admin validation.

## Suggested Point Rules

- Complete normal test: 10 points
- Complete critical test: 20 points
- Complete edge test: 25 points
- Submit useful evidence: 10 points
- Valid low-severity bug: 20 points
- Valid medium bug: 40 points
- Valid high-severity bug: 75 points
- Valid critical bug: 100 points
- Complete all daily assignments: 30 bonus points
- 5-day testing streak: 50 bonus points

## Badges

Examples:

- Critical Tester
- Edge Case Hunter
- Regression Guardian
- Bug Hunter
- Release Hero
- Screenshot Pro
- Perfect Week
- First Valid Bug
- 10 Tests Completed
- 100 Tests Completed

## Leaderboards

Leaderboards should be available by:

- Daily
- Weekly
- Monthly
- Release
- Product
- Tester group

Leaderboard columns:

- Rank
- Tester
- Tests completed
- Valid bugs found
- Quality score
- Points
- Streak

## Quality Score

Each tester should have a quality score based on:

- Bug report clarity
- Reproduction steps quality
- Evidence usefulness
- Admin validation rate
- Low false-positive rate
- Completion consistency

This prevents testers from gaming the system by submitting many weak reports.

## Tester Dashboard

Tester dashboard should show:

- Current points
- Current rank
- Streak
- Badges earned
- Assigned missions
- Completed missions
- Bugs accepted
- Bugs rejected
- Quality score
- Next badge progress

## Admin Controls

Admin should be able to:

- Enable/disable gamification
- Adjust point values
- Reset leaderboard by release/period
- Exclude testers from leaderboard
- Approve/reject bug points
- Give manual bonus points
- Add private notes on tester quality

## Anti-Abuse Rules

The system should detect or flag:

- Too many low-quality failed reports
- Repeated duplicate bugs
- Very short test times
- Copy-pasted notes
- Same evidence reused many times
- High skip rate
- Suspicious point farming

## Team Recognition

The system may generate weekly recognition summaries:

- Top tester of the week
- Best bug report
- Most improved tester
- Best critical testing coverage
- Best release support