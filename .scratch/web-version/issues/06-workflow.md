# Deployment workflow

Status: closed
Blocked by: 04 (implemented), 05 (implemented)

## What

A push to `main` checks, tests, builds and deploys the web version.

Spec: section 7.

## Changes

- `.github/workflows/pages.yml`, from the sketch in [research.md, section 3](../research.md#workflow). Check the action versions against their repositories first.

It is blocked by the credit so that the site cannot go live without it.

## Acceptance criteria

- `BASE_PATH` comes from `configure-pages` and is not written into the workflow.
- Only the deploy job can write to Pages, and a failed check or test stops the deployment.
- The workflow is valid according to `actionlint`. It first runs for real in [Go live](07-go-live.md).
