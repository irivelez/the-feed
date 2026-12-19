import fs from "node:fs";
import path from "node:path";
import Nav from "../Nav";
import SwipeGallery from "./SwipeGallery";
import "./swipes.css";

export const metadata = {
  title: "Visual Swipe Files — Signal Brief",
  description: "Curated, verified high-performing visual posts from X (400K+ views) and LinkedIn — complete with opening hooks, uncropped assets, and verified metrics.",
};

function loadSwipes() {
  const candidates = [
    path.join(process.cwd(), "public/api/swipes/index.json"),
    path.join(process.cwd(), "../swipes/index.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  }
  return { updated_at: null, items: [] };
}

export default function SwipesPage() {
  const data = loadSwipes();
  const items = Array.isArray(data.items) ? data.items : [];
  const xCount = items.filter((i) => i.platform === "x").length;
  const liCount = items.filter((i) => i.platform === "linkedin").length;
  const updated = data.updated_at
    ? new Date(data.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "";
  return <SwipeGallery items={items} updated={updated} xCount={xCount} liCount={liCount} nav={<Nav here="swipes" />} />;
}
