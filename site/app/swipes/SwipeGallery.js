"use client";
import { useEffect, useMemo, useState } from "react";

const FORMAT_LABELS = {
  all: "All formats",
  chart: "Chart",
  infographic: "Infographic",
  diagram: "Diagram",
  annotated_ui: "Annotated UI",
  carousel_slides: "Carousel / Slides",
};

function fmtNum(n) {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2).replace(/\.00$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(n);
}

function fmtDate(iso) {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export default function SwipeGallery({ initialData }) {
  const [data, setData] = useState(initialData);
  const [format, setFormat] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [creator, setCreator] = useState("all");
  const [only100k, setOnly100k] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("views");
  const [activeItem, setActiveItem] = useState(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [copiedId, setCopiedId] = useState(null);

  // Live fetch fallback / refresh from /api/swipes/index.json
  useEffect(() => {
    fetch("/api/swipes/index.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && Array.isArray(j.items) && j.items.length > 0) setData(j);
      })
      .catch(() => {});
  }, []);

  // Close modal on Escape
  useEffect(() => {
    if (!activeItem) return;
    const onKey = (e) => {
      if (e.key === "Escape") setActiveItem(null);
      if (e.key === "ArrowRight" && activeItem.images.length > 1) {
        setSlideIdx((i) => Math.min(activeItem.images.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft" && activeItem.images.length > 1) {
        setSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeItem]);

  const items = data?.items || [];

  const creators = useMemo(() => {
    const map = new Map();
    for (const it of items) map.set(it.handle, it.creator_name);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => {
        if (format !== "all" && it.format_type !== format) return false;
        if (platform !== "all" && it.platform !== platform) return false;
        if (creator !== "all" && it.handle !== creator) return false;
        if (only100k && !it.metrics?.meets_100k_views) return false;
        if (q) {
          const hay = [
            it.creator_name,
            it.handle,
            it.hook,
            it.full_text,
            it.why_it_works,
            ...(it.tags || []),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "views") return (b.metrics?.views ?? -1) - (a.metrics?.views ?? -1);
        if (sortBy === "bookmarks") return (b.metrics?.bookmarks ?? -1) - (a.metrics?.bookmarks ?? -1);
        if (sortBy === "ratio") return (b.metrics?.bookmarks_to_likes ?? -1) - (a.metrics?.bookmarks_to_likes ?? -1);
        return String(b.published_at || "").localeCompare(String(a.published_at || ""));
      });
  }, [items, format, platform, creator, only100k, query, sortBy]);

  function openModal(item) {
    setActiveItem(item);
    setSlideIdx(0);
    setCopiedId(null);
  }

  async function copyHook(item) {
    try {
      await navigator.clipboard.writeText(item.hook);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1800);
    } catch {}
  }

  return (
    <>
      <div className="sw-head">
        <div>
          <h1>Visual Swipe Files</h1>
          <p>
            Verified high-performing infographics, diagrams, charts, annotated UI screenshots, and
            carousels — locally archived for human reference and content agents.
          </p>
        </div>
        <a className="sw-api-btn" href="/api/swipes/index.json" target="_blank" rel="noreferrer">
          JSON Index ↗
        </a>
      </div>

      <div className="sw-controls">
        <div className="sw-pills" role="group" aria-label="Filter by format">
          {Object.entries(FORMAT_LABELS).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`sw-pill ${format === k ? "on" : ""}`}
              onClick={() => setFormat(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sw-filters">
          <input
            type="search"
            className="sw-input"
            placeholder="Search hooks, topics, tags, creators..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search swipes"
          />

          <select
            className="sw-select"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            aria-label="Filter by platform"
          >
            <option value="all">All platforms</option>
            <option value="x">X</option>
            <option value="linkedin">LinkedIn</option>
          </select>

          <select
            className="sw-select"
            value={creator}
            onChange={(e) => setCreator(e.target.value)}
            aria-label="Filter by creator"
          >
            <option value="all">All creators ({creators.length})</option>
            {creators.map(([h, name]) => (
              <option key={h} value={h}>
                {name} ({h})
              </option>
            ))}
          </select>

          <label className="sw-toggle">
            <input
              type="checkbox"
              checked={only100k}
              onChange={(e) => setOnly100k(e.target.checked)}
            />
            100K+ views only
          </label>

          <select
            className="sw-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort swipes"
          >
            <option value="views">Sort: Most Views</option>
            <option value="bookmarks">Sort: Most Bookmarks</option>
            <option value="ratio">Sort: Bookmark / Like Ratio</option>
            <option value="newest">Sort: Newest</option>
          </select>
        </div>
      </div>

      <div className="sw-summary">
        <span>
          Showing <strong>{filtered.length}</strong> of {items.length} verified swipes
        </span>
        {data?.updated_at && <span>Updated {fmtDate(data.updated_at)}</span>}
      </div>

      {filtered.length === 0 ? (
        <div className="sw-empty">No swipes match those filters. Try clearing one above.</div>
      ) : (
        <div className="sw-masonry">
          {filtered.map((item) => {
            const cover = item.images[0];
            const m = item.metrics || {};
            return (
              <article
                key={item.id}
                className="sw-card"
                onClick={() => openModal(item)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openModal(item);
                  }
                }}
              >
                <div className="sw-media">
                  <img
                    src={cover.public_url}
                    alt={cover.alt || item.hook}
                    width={cover.width}
                    height={cover.height}
                    loading="lazy"
                  />
                  {item.images.length > 1 && (
                    <span className="sw-slide-badge">{item.images.length} slides</span>
                  )}
                </div>
                <div className="sw-body">
                  <div className="sw-badges">
                    <span className={`sw-badge plat-${item.platform}`}>
                      {item.platform === "x" ? "X" : "LinkedIn"}
                    </span>
                    <span className="sw-badge">{FORMAT_LABELS[item.format_type] || item.format_type}</span>
                    {!m.meets_100k_views && <span className="sw-badge watch">Watchlist</span>}
                  </div>
                  <div className="sw-creator">
                    {item.creator_name}
                    <span>
                      {item.handle} · {fmtDate(item.published_at)}
                    </span>
                  </div>
                  <p className="sw-hook">{item.hook}</p>
                  <div className="sw-metrics">
                    {item.platform === "x" ? (
                      <>
                        <span>
                          <b>{fmtNum(m.views)}</b> views
                        </span>
                        <span>
                          <b>{fmtNum(m.bookmarks)}</b> saves
                        </span>
                        {m.bookmarks_to_likes !== null && m.bookmarks_to_likes !== undefined && (
                          <span>
                            <b>{m.bookmarks_to_likes}x</b> bm/like
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span>
                          <b>{fmtNum(m.reactions)}</b> reactions
                        </span>
                        <span>
                          <b>{fmtNum(m.comments)}</b> comments
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeItem && (
        <div
          className="sw-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.hook}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveItem(null);
          }}
        >
          <div className="sw-modal">
            <div className="sw-modal-media">
              <img
                className="sw-full"
                src={activeItem.images[slideIdx]?.public_url}
                alt={activeItem.images[slideIdx]?.alt || activeItem.hook}
              />
              {activeItem.images.length > 1 && (
                <>
                  <div className="sw-carousel-nav">
                    <button
                      type="button"
                      disabled={slideIdx === 0}
                      onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Prev
                    </button>
                    <span>
                      Slide {slideIdx + 1} / {activeItem.images.length}
                    </span>
                    <button
                      type="button"
                      disabled={slideIdx === activeItem.images.length - 1}
                      onClick={() =>
                        setSlideIdx((i) => Math.min(activeItem.images.length - 1, i + 1))
                      }
                    >
                      Next →
                    </button>
                  </div>
                  <div className="sw-thumbs">
                    {activeItem.images.map((im, idx) => (
                      <button
                        key={im.public_url}
                        type="button"
                        className={idx === slideIdx ? "on" : ""}
                        onClick={() => setSlideIdx(idx)}
                        aria-label={`Slide ${idx + 1}`}
                      >
                        <img src={im.public_url} alt={`Thumb ${idx + 1}`} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="sw-modal-info">
              <div className="sw-modal-top">
                <div>
                  <div className="sw-badges">
                    <span className={`sw-badge plat-${activeItem.platform}`}>
                      {activeItem.platform === "x" ? "X" : "LinkedIn"}
                    </span>
                    <span className="sw-badge">
                      {FORMAT_LABELS[activeItem.format_type] || activeItem.format_type}
                    </span>
                  </div>
                  <div className="sw-creator">
                    {activeItem.creator_name}
                    <span>
                      {activeItem.handle} · {fmtDate(activeItem.published_at)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="sw-close"
                  onClick={() => setActiveItem(null)}
                  aria-label="Close modal"
                >
                  ✕
                </button>
              </div>

              <div className="sw-stat-grid">
                {activeItem.platform === "x" ? (
                  <>
                    <div className="sw-stat">
                      <small>Views</small>
                      <strong>{fmtNum(activeItem.metrics?.views)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>Bookmarks</small>
                      <strong>{fmtNum(activeItem.metrics?.bookmarks)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>BM / Like</small>
                      <strong>
                        {activeItem.metrics?.bookmarks_to_likes !== null
                          ? `${activeItem.metrics.bookmarks_to_likes}x`
                          : "—"}
                      </strong>
                    </div>
                    <div className="sw-stat">
                      <small>Likes</small>
                      <strong>{fmtNum(activeItem.metrics?.likes)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>Reposts</small>
                      <strong>{fmtNum(activeItem.metrics?.reposts)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>Replies</small>
                      <strong>{fmtNum(activeItem.metrics?.replies)}</strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="sw-stat">
                      <small>Reactions</small>
                      <strong>{fmtNum(activeItem.metrics?.reactions)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>Comments</small>
                      <strong>{fmtNum(activeItem.metrics?.comments)}</strong>
                    </div>
                    <div className="sw-stat">
                      <small>Views</small>
                      <strong>Not public</strong>
                    </div>
                  </>
                )}
              </div>

              {activeItem.metrics?.threshold_note && (
                <div className="sw-note">{activeItem.metrics.threshold_note}</div>
              )}

              <div className="sw-why">
                <strong>Why it works</strong>
                {activeItem.why_it_works}
              </div>

              <div className="sw-fulltext">{activeItem.full_text}</div>

              {activeItem.tags?.length > 0 && (
                <div className="sw-tags">
                  {activeItem.tags.map((t) => (
                    <span key={t} className="sw-tag">
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="sw-actions">
                <button
                  type="button"
                  className="sw-btn primary"
                  onClick={() => copyHook(activeItem)}
                >
                  {copiedId === activeItem.id ? "Copied hook!" : "Copy hook"}
                </button>
                <a
                  className="sw-btn"
                  href={activeItem.post_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open original post ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
