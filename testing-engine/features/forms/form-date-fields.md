# Feature: Form Date Fields

id: form-date-fields
product: smrte-mobile
status: focus
risk: high
owner: Forms Team
last_release_affected: smrtE 2.7.1
tags: forms, dates, validation

## Description

Date fields in forms collect scheduled work dates, inspection dates, and follow-up due dates.

## Requirements

- Date fields should save the selected value exactly.
- Invalid dates should be rejected with a clear message.
- Required date fields should block submission when empty.
- Timezone changes should not move the selected calendar date.

## Test Categories

### Critical

weight: 5
blocks_release: true
required_evidence: screenshot
skill: any

Prompt:

Create a scenario where a tester submits a form with required date fields and verifies saved values after reopening the form.

Expected checks:

- Required validation appears when expected.
- Saved dates match selected dates.
- Form history reflects the submitted date values.

### Edge

weight: 4
blocks_release: false
required_evidence: screenshot
skill: experienced

Prompt:

Create an edge-case scenario using leap dates, past dates, empty required values, or timezone changes.

### Normal

weight: 3
blocks_release: false
skill: any

Prompt:

Create a normal scenario for entering and submitting date values in a form.
