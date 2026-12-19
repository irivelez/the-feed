import fs from "node:fs";
import path from "node:path";
import Nav from "../Nav";
import SwipeGallery from "./SwipeGallery";
import "./swipes.css";

export const metadata = {
  title: "Visual Swipe Files — Signal Brief",
  description: "Verified high-performing visual posts (infographics, diagrams, charts, annotated UI, and carousels) archived for human and agent reference.",
};

function loadSwipes() {
  const p = path.join(process.cwd(), "public/api/swipes/index.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export default function SwipesPage() {
  const initialData = loadSwipes();
  return (
    <main>
      <Nav here="swipes" />
      <SwipeGallery initialData={initialData} />
    </main>
  );
}
