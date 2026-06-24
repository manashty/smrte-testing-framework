# Feature: User Permissions

id: user-permissions
product: smrte-web-dashboard
status: active
risk: critical
owner: Admin Team
tags: admin, security, roles

## Description

Admins configure user roles and decide who can view, edit, assign, and export data.

## Requirements

- Unauthorized users should not see restricted controls.
- Role changes should apply after the user refreshes their session.
- Audit logs should record permission changes.
- Export actions should respect role permissions.

## Test Categories

### Critical

weight: 5
blocks_release: true
required_evidence: screenshot
skill: experienced

Prompt:

Create a scenario where an admin changes a user's role and verifies restricted actions are enforced.

### Edge

weight: 4
blocks_release: false
required_evidence: logs
skill: expert

Prompt:

Create an edge-case scenario involving a role change while the target user is already signed in.
