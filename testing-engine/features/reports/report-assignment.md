# Feature: Report Assignment

id: report-assignment
product: smrte-mobile
status: focus
risk: critical
owner: Reports Team
last_release_affected: smrtE 2.7.1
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
skill: experienced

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
skill: any

Prompt:

Create a normal happy-path scenario for assigning a report to a team member.

### Edge

weight: 4
blocks_release: false
required_evidence: screen recording
skill: experienced

Prompt:

Create an edge-case scenario involving changing assignees, invalid due dates, duplicate assignment, or poor network connection.

### Low Priority

weight: 1
blocks_release: false
skill: any

Prompt:

Create a scenario focused on labels, visual layout, helper text, and usability of the assignment screen.
