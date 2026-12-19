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
