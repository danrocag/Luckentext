# Go live

Status: ready-for-human
Blocked by: 06 (implemented)

## What

The site is online at `https://danrocag.github.io/Luckentext/`.

## Steps

1. On GitHub, under Settings → Pages, set Source to "GitHub Actions". Do this first: the workflow fails while Pages is off.
2. Merge the work into `main` and push. This also publishes the `separate-progress` work, which is not on `main` yet.
3. Wait for the workflow to finish.

## Acceptance criteria

On the live site:

- Both pages open directly and through the sidebar.
- A completed Sentence still counts after a reload.
- The credit is there and its links work.
