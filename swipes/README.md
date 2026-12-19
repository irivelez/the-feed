# Visual Swipe Files

Append-only library of verified, high-performing visual posts (infographics, diagrams, charts, annotated UI screenshots, and carousels/slides) for Irina and downstream content agents.

## Source of Truth
- `swipes/index.json` — master append-only index (synced to `site/public/api/swipes/index.json`)
- `swipes/items/<id>.json` — individual swipe records
- `swipes/img/<platform>/<handle>/<YYYY-MM-DD>_<post_id>_<idx>.<ext>` — locally downloaded images (synced to `site/public/swipes/img/`)

## Quality Bar & Rules
1. **Visual craft only:** Accept only crisp infographics, diagrams, charts, annotated UI screenshots, or carousel/slide decks. Visually inspect every downloaded image before accepting. Reject text-only posts, face-only selfies, lifestyle/vacation photos, memes, brand hero banners, and plain unannotated text screenshots.
2. **X outliers (`>= 400,000` views bare minimum):** On X, require verified `impression_count >= 400,000` (prioritizing `>= 500,000` or high bookmarks-to-likes ratio). Do **not** pull Rubén Hassid from X — track Rubén on LinkedIn only.
3. **LinkedIn watchlist (via Monid, zero personal login):** Pull recent public posts (`>= 48h` old so engagement has settled) via Monid's `AnyAPI /linkedin.profile_posts_full` (`fetchin` route, ~$0.004/creator) for:
   - **Rubén Hassid** (`ruben-hassid`)
   - **Lara Acosta** (`laraacostar`)
   - **Steven Bartlett / The Diary of a CEO** (`steven-bartlett-56986834`)
   Compute each creator's recent median reactions across settled original posts (when `>= 5` posts are available) and record both `outlier_multiplier` and `creator_median_reactions`. Never invent view counts (`views: null`, `threshold_note: "LinkedIn does not expose public view counts"`).
4. **Never touch signed-in LinkedIn:** All automated LinkedIn collection runs strictly through Monid public endpoints — never Irina's personal LinkedIn session.
5. **Complete swipe anatomy:** Every record stores the verbatim `full_text`, exact opening `hook`, locally downloaded uncropped `images[]`, verified `metrics`, `format_type`, `tags`, and a concise `why_it_works` breakdown covering both hook and visual craft.

## Sync & Deploy
```bash
node pipeline/scripts/sync-swipes.mjs
cd site && npm run build
```
