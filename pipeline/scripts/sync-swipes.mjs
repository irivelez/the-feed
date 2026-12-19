#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const swipesDir = path.join(repoRoot, "swipes");
const indexPath = path.join(swipesDir, "index.json");
const publicApiDir = path.join(repoRoot, "site/public/api/swipes");
const publicImgDir = path.join(repoRoot, "site/public/swipes/img");

const ALLOWED_FORMATS = new Set([
  "infographic",
  "diagram",
  "chart",
  "annotated_ui",
  "carousel_slides",
]);

if (!fs.existsSync(indexPath)) {
  console.error("Missing swipes/index.json");
  process.exit(1);
}

const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
if (!Array.isArray(index.items) || index.items.length === 0) {
  console.error("swipes/index.json must contain a non-empty items array");
  process.exit(1);
}

const seenIds = new Set();
let imageCount = 0;

for (const item of index.items) {
  if (!item.id || seenIds.has(item.id)) {
    console.error("Missing or duplicate item id:", item.id);
    process.exit(1);
  }
  seenIds.add(item.id);
  if (!ALLOWED_FORMATS.has(item.format_type)) {
    console.error(`Invalid format_type "${item.format_type}" on ${item.id}`);
    process.exit(1);
  }
  if (item.platform === "x") {
    const views = item.metrics?.views ?? 0;
    if (views < 400000) {
      console.error(`X item ${item.id} has views=${views} < 400000 minimum`);
      process.exit(1);
    }
    if ((item.handle || "").toLowerCase().includes("rubenhassid")) {
      console.error(`X item ${item.id} violates Ruben LinkedIn-only rule`);
      process.exit(1);
    }
  }
  if (!Array.isArray(item.images) || item.images.length === 0) {
    console.error(`Item ${item.id} has no images`);
    process.exit(1);
  }
  for (const img of item.images) {
    const absSrc = path.join(repoRoot, img.local_path);
    if (!fs.existsSync(absSrc)) {
      console.error(`Missing image file: ${img.local_path} (item ${item.id})`);
      process.exit(1);
    }
    const stat = fs.statSync(absSrc);
    if (stat.size === 0) {
      console.error(`Empty image file: ${img.local_path}`);
      process.exit(1);
    }
    imageCount++;
  }
}

// ---- Agent-optimized anatomy validation (schema 1.1.0+) ----
const ANATOMY_STRING_FIELDS = [
  "hook",
  "hook_pattern",
  "body_structure",
  "visual_role",
  "format",
];
const ANATOMY_COUNT_FIELDS = ["word_count", "line_count", "char_count"];
const SNAKE = /^[a-z0-9]+(_[a-z0-9]+)*$/;

function nonemptyLines(text) {
  return text.split("\n").filter((l) => l.trim()).map((l) => l.replace(/\s+$/, ""));
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

for (const item of index.items) {
  const text = item.full_text;
  if (typeof text !== "string" || !text.trim()) fail(`Item ${item.id} has empty full_text`);
  if (/(\u2026|\.\.\.)\s*$/.test(text.trim())) {
    fail(`Item ${item.id} full_text ends with an ellipsis (likely truncated)`);
  }
  // X long posts (>280 chars) must come from note_tweet; a ~280-char cutoff mid-sentence is truncation.
  if (item.platform === "x" && text.length >= 270 && text.length <= 330) {
    const beforeLink = text.replace(/(\s*https:\/\/t\.co\/\w+)+\s*$/, "").trim();
    if (/(\b(have|a|an|the|to|of|and|where|model|-)|,)$/i.test(beforeLink)) {
      fail(`Item ${item.id} full_text looks truncated at the 280-char X limit; refetch note_tweet.text`);
    }
  }
  const a = item.anatomy;
  if (!a || typeof a !== "object") fail(`Item ${item.id} is missing anatomy object`);
  for (const f of ANATOMY_STRING_FIELDS) {
    if (typeof a[f] !== "string" || !a[f].trim()) fail(`Item ${item.id} anatomy.${f} must be a non-empty string`);
  }
  for (const f of ["hook_pattern", "body_structure", "visual_role"]) {
    if (!SNAKE.test(a[f])) fail(`Item ${item.id} anatomy.${f} "${a[f]}" must be a snake_case slug`);
  }
  if (!(a.second_line === null || (typeof a.second_line === "string" && a.second_line.trim()))) {
    fail(`Item ${item.id} anatomy.second_line must be a string or null`);
  }
  if (!(a.cta === null || (typeof a.cta === "string" && a.cta.trim()))) {
    fail(`Item ${item.id} anatomy.cta must be a string or null`);
  }
  if (typeof a.cta === "string" && !text.includes(a.cta)) {
    fail(`Item ${item.id} anatomy.cta is not a verbatim line from full_text`);
  }
  const lines = nonemptyLines(text);
  if (a.hook !== lines[0]) fail(`Item ${item.id} anatomy.hook is not the exact first line of full_text`);
  const expectedSecond = lines.length > 1 ? lines[1] : null;
  if (a.second_line !== expectedSecond) fail(`Item ${item.id} anatomy.second_line is not the exact second non-empty line`);
  const expected = {
    word_count: text.split(/\s+/).filter(Boolean).length,
    line_count: text.split("\n").length,
    char_count: [...text].length,
  };
  for (const f of ANATOMY_COUNT_FIELDS) {
    if (a[f] !== expected[f]) fail(`Item ${item.id} anatomy.${f}=${a[f]} but computed ${expected[f]}`);
  }
  // Per-item record must stay in sync with the index
  const itemFile = path.join(swipesDir, "items", `${item.id}.json`);
  if (fs.existsSync(itemFile)) {
    const rec = JSON.parse(fs.readFileSync(itemFile, "utf8"));
    if (rec.full_text !== text || JSON.stringify(rec.anatomy) !== JSON.stringify(a)) {
      fail(`swipes/items/${item.id}.json is out of sync with index.json (full_text/anatomy)`);
    }
  }
}

// Sync index.json -> site/public/api/swipes/index.json
fs.mkdirSync(publicApiDir, { recursive: true });
fs.copyFileSync(indexPath, path.join(publicApiDir, "index.json"));

// Clean and mirror swipes/img/ -> site/public/swipes/img/ so pruned images never linger
fs.rmSync(publicImgDir, { recursive: true, force: true });

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

copyRecursive(path.join(swipesDir, "img"), publicImgDir);

console.log(`Synced ${index.items.length} swipe items (${imageCount} images) -> site/public/api/swipes/index.json & site/public/swipes/img/`);
