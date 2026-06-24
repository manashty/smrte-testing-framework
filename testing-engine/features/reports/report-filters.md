# Feature: Report Filters

id: report-filters
product: smrte-web-dashboard
status: stable
risk: medium
owner: Reports Team
tags: reports, search, web

## Description

Dashboard users filter reports by project, assignee, status, due date, and report type.

## Requirements

- Filters should combine predictably.
- Reset should clear all active filters.
- Empty states should explain when no reports match.
- Shared report links should preserve filter context.

## Test Categories

### Normal

weight: 3
blocks_release: false
skill: any

Prompt:

Create a happy-path scenario where a manager filters reports by project and status.

### Edge

weight: 3
blocks_release: false
required_evidence: screenshot
skill: any

Prompt:

Create an edge case with multiple filters, no matches, and a reset action.

### Low Priority

weight: 1
blocks_release: false
skill: any

Prompt:

Create a usability scenario focused on filter labels, spacing, and empty state copy.
