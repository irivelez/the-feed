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

## Agent-Optimized Anatomy (schema 1.1.0)

The human gallery at `/swipes/` stays clean. For downstream content agents (Showrunner, Angle Lab, Copy Desk, etc.), every item in `swipes/index.json`, `swipes/items/<id>.json`, and `/api/swipes/index.json` carries an `anatomy` object that describes *mechanically* how the winning post is built. It extends the legacy `irivelez/content-assets` index columns (`hook`, `second_line`, `format`, metrics, `has_visual`), which paired the written hook + second line with the visual hook.

`full_text` is the complete, verbatim post copy (never truncated; for X long posts it is the full `note_tweet.text`).

| Field | Meaning |
|---|---|
| `hook` | Exact verbatim first non-empty line of `full_text` (trailing whitespace trimmed). |
| `second_line` | Exact verbatim next non-empty line — the line that earns the LinkedIn "see more" click / keeps the X scroll. `null` for single-line posts. |
| `hook_pattern` | Named hook mechanic, snake_case (e.g. `reverse_psychology`, `disarming_confession`, `urgency_bookmark`, `data_shock`, `show_dont_tell_launch`, `numbered_playbook`, `contrarian_command`, `time_boxed_promise`, `urgent_plea`, `curiosity_question`, `research_question`, `capability_demo`, `casual_proof_reaction`, `urgency_alert`, `contrarian_data_claim`). |
| `body_structure` | How the body is organized (e.g. `numbered_steps`, `numbered_resource_list`, `leveled_resource_list`, `bullet_breakdown`, `story_to_lesson_framework`, `short_launch_announcement`, `finding_then_caveat`, `finding_then_implication`, `stat_then_report_link`, `numbered_thread_launch`, `single_line_reaction`). |
| `cta` | Exact verbatim call-to-action line as published, or `null` when the post has none. Never invented. |
| `cta_position` | `closing`, `hook` (CTA sits inside the opening line), or `null`. |
| `visual_role` | How the image pairs with the copy (e.g. `proof_chart`, `benchmark_table`, `saveable_cheatsheet`, `step_by_step_workflow`, `before_after_grid`, `annotated_teardown`, `annotated_proof_screenshot`, `architecture_diagram`, `data_infographic`, `logo_mosaic_infographic`, `product_ui_screenshot`). |
| `visual_description` | One-line factual description of the visual asset. |
| `format` | Visual format (same vocabulary as `format_type`). |
| `has_visual`, `image_count` | Whether a visual is attached and how many assets. |
| `word_count` | Whitespace-separated tokens in `full_text`. |
| `line_count` | Lines in `full_text` split on newlines, blank lines included. |
| `char_count` | Unicode code points in `full_text`. |
| `success_signal` | Verified proof it won: X → `views`, `likes`, `bookmarks`, `bookmarks_to_likes`; LinkedIn → `reactions`, `comments`, `creator_median_reactions`, `outlier_multiplier` (views are `null`; LinkedIn does not expose them). Mirrors the legacy "viral: … Nx median" notes. |

`pipeline/scripts/sync-swipes.mjs` validates every item before syncing: `anatomy` present, slugs snake_case, `hook`/`second_line` equal the exact lines of `full_text`, `cta` verbatim or `null`, counts recomputed, `full_text` not ending in an ellipsis or cut at the 280-char X limit, and `swipes/items/<id>.json` in sync with the index.

Legacy top-level `hook` is kept unchanged for backwards compatibility; on a few older records it joins the first two lines. Agents should use `anatomy.hook` and `anatomy.second_line`.

## Sync & Deploy
```bash
node pipeline/scripts/sync-swipes.mjs
cd site && npm run build
```
