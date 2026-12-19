# Visual Swipe Files

Append-only library of verified, high-performing visual posts (infographics, diagrams, charts, annotated UI screenshots, and carousels/slides) for Irina and downstream content agents.

## Source of Truth
- `swipes/index.json` — master append-only index (synced to `site/public/api/swipes/index.json`)
- `swipes/items/<id>.json` — individual swipe records
- `swipes/img/<platform>/<handle>/<YYYY-MM-DD>_<post_id>_<idx>.<ext>` — locally downloaded images (synced to `site/public/swipes/img/`)

## Quality Bar & Rules
1. **Visual craft only:** Accept only crisp infographics, diagrams, charts, annotated UI screenshots, or carousel/slide decks. Visually inspect every image before accepting. Reject text-only posts, face-only selfies, memes, brand hero banners, and plain unannotated text screenshots.
2. **Verified outliers:** On X, require verified `impression_count >= 100,000` (prioritizing `>= 500,000` or high bookmarks-to-likes). Watchlist exceptions (e.g. Rubén Hassid high-bookmark visuals or public logged-out LinkedIn posts where view counts are unavailable) must set `threshold_note` honestly.
3. **Never touch signed-in LinkedIn:** Only public logged-out URLs or X API reads are allowed.
4. **Append-only:** Never overwrite or delete past winners. Deduplicate by `id` (`<platform>-<handle>-<post_id>`) before appending new items.

## Syncing to the Site
```bash
node pipeline/scripts/sync-swipes.mjs
```
Validates `swipes/index.json` and every referenced image file, then copies them idempotently into `site/public/api/swipes/index.json` and `site/public/swipes/img/`.
