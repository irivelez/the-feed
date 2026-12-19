"use client";

import { useState, useMemo, useEffect, useCallback } from "react";

const FORMAT_FILTERS = [
  { id: "all", label: "All" },
  { id: "infographic", label: "Infographics" },
  { id: "chart", label: "Charts" },
  { id: "annotated_ui", label: "Annotated UI" },
  { id: "diagram", label: "Diagrams" },
  { id: "carousel_slides", label: "Carousels" },
];

const VIEW_MODES = [
  { id: "all", label: "All", icon: null },
  { id: "outliers", label: "Outliers", icon: "🚀" },
  { id: "high_saves", label: "High Saves", icon: "💎" },
  { id: "top", label: "Top Performers", icon: "🏆" },
];

const AVATAR_PALETTES = [
  ["#4f46e5", "#7c3aed"],
  ["#0f766e", "#14b8a6"],
  ["#0369a1", "#38bdf8"],
  ["#b45309", "#f59e0b"],
  ["#be123c", "#f43f5e"],
  ["#1d4ed8", "#60a5fa"],
  ["#374151", "#6b7280"],
];

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < (s || "").length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function initials(name) {
  const parts = (name || "?").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function fmtNum(n) {
  if (n === null || n === undefined) return "—";
  if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.00$/, "") + "M";
  if (n >= 10000) return Math.round(n / 1000) + "K";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatLabel(ft) {
  switch (ft) {
    case "infographic": return "Infographic";
    case "chart": return "Chart";
    case "annotated_ui": return "Annotated UI";
    case "diagram": return "Diagram";
    case "carousel_slides": return "Carousel";
    default: return ft;
  }
}

function getOutlierBadge(item) {
  const m = item.metrics || {};
  if (item.platform === "linkedin" && typeof m.outlier_multiplier === "number") {
    const isStrong = m.outlier_multiplier >= 1.5;
    return {
      text: m.outlier_multiplier.toFixed(2).replace(/0$/, "").replace(/\.$/, "") + "×",
      title: "Verified " + m.outlier_multiplier + "× vs creator's recent median (" + m.creator_median_reactions + " reactions)",
      tone: isStrong ? "mint" : "neutral",
    };
  }
  if (item.platform === "x") {
    const btl = m.bookmarks_to_likes_ratio ?? m.bookmarks_to_likes;
    if (typeof btl === "number" && btl >= 0.8) {
      return {
        text: btl.toFixed(2) + "× saves",
        title: fmtNum(m.bookmarks) + " bookmarks vs " + fmtNum(m.likes) + " likes (" + fmtNum(m.views) + " views)",
        tone: "violet",
      };
    }
    if (typeof m.views === "number") {
      return {
        text: fmtNum(m.views) + " views",
        title: "Verified " + m.views.toLocaleString() + " impressions on X",
        tone: m.views >= 1000000 ? "mint" : "blue",
      };
    }
  }
  return null;
}

// Exact opening lines of the verbatim post (agent anatomy when present, else derived).
function openingLines(item) {
  const lines = (item.full_text || "").split("\n").filter((l) => l.trim()).map((l) => l.replace(/\s+$/, ""));
  const a = item.anatomy || {};
  return {
    hook: a.hook || lines[0] || item.hook || "",
    second: a.second_line !== undefined ? a.second_line : lines.length > 1 ? lines[1] : null,
  };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {}
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

function scoreTopPerformer(item) {
  const m = item.metrics || {};
  if (item.platform === "x") return (m.views || 0) / 1000;
  return (m.outlier_multiplier || 1) * 400 + (m.reactions || 0) * 0.25;
}

function isOutlier(item) {
  const m = item.metrics || {};
  if (item.platform === "linkedin") return (m.outlier_multiplier || 0) >= 1.5;
  return (m.views || 0) >= 600000;
}

function isHighSaves(item) {
  const m = item.metrics || {};
  if (item.platform === "x") {
    const btl = m.bookmarks_to_likes_ratio ?? m.bookmarks_to_likes ?? 0;
    return btl >= 0.32 || (m.bookmarks || 0) >= 1000;
  }
  return (m.reposts || 0) >= 50 || (m.comments || 0) >= 200;
}

export default function SwipeGallery({ items, updated, xCount, liCount, nav }) {
  const [theme, setTheme] = useState("light");
  const [format, setFormat] = useState("all");
  const [viewMode, setViewMode] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [activeItem, setActiveItem] = useState(null);
  const [modalSlide, setModalSlide] = useState(0);
  const [copiedFullId, setCopiedFullId] = useState(null);
  const [zoomed, setZoomed] = useState(false);
  const [cardSlides, setCardSlides] = useState({});

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("swipes-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch {}
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      window.localStorage.setItem("swipes-theme", next);
    } catch {}
  };

  const openModal = useCallback((item) => {
    setActiveItem(item);
    setModalSlide(0);
    setZoomed(false);
  }, []);

  const closeModal = useCallback(() => {
    setActiveItem(null);
  }, []);

  useEffect(() => {
    if (!activeItem) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setZoomed((z) => {
          if (!z) closeModal();
          return false;
        });
      }
      if (e.key === "ArrowRight" && activeItem.images.length > 1) {
        setModalSlide((s) => (s + 1) % activeItem.images.length);
      }
      if (e.key === "ArrowLeft" && activeItem.images.length > 1) {
        setModalSlide((s) => (s - 1 + activeItem.images.length) % activeItem.images.length);
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [activeItem, closeModal]);

  const copyHook = async (e, item) => {
    if (e) e.stopPropagation();
    try {
      await copyText(item.hook || "");
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1600);
    } catch {}
  };

  const copyFull = async (e, item) => {
    if (e) e.stopPropagation();
    try {
      await copyText(item.full_text || "");
      setCopiedFullId(item.id);
      setTimeout(() => setCopiedFullId((cur) => (cur === item.id ? null : cur)), 1600);
    } catch {}
  };

  const formatCounts = useMemo(() => {
    const counts = { all: items.length };
    for (const it of items) {
      counts[it.format_type] = (counts[it.format_type] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = items.filter((it) => {
      if (platform !== "all" && it.platform !== platform) return false;
      if (format !== "all" && it.format_type !== format) return false;
      if (viewMode === "outliers" && !isOutlier(it)) return false;
      if (viewMode === "high_saves" && !isHighSaves(it)) return false;
      if (q) {
        const hay = [
          it.creator_name,
          it.handle,
          it.hook,
          it.full_text,
          it.why_it_works,
          it.format_type,
          ...(it.tags || []),
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (viewMode === "top") {
      list = [...list].sort((a, b) => scoreTopPerformer(b) - scoreTopPerformer(a));
    } else if (viewMode === "outliers") {
      list = [...list].sort((a, b) => {
        const am = a.metrics?.outlier_multiplier ?? (a.metrics?.views || 0) / 400000;
        const bm = b.metrics?.outlier_multiplier ?? (b.metrics?.views || 0) / 400000;
        return bm - am;
      });
    } else if (viewMode === "high_saves") {
      list = [...list].sort((a, b) => {
        const as = a.metrics?.bookmarks ?? (a.metrics?.reposts || 0) * 10;
        const bs = b.metrics?.bookmarks ?? (b.metrics?.reposts || 0) * 10;
        return bs - as;
      });
    }
    return list;
  }, [items, platform, format, viewMode, query]);

  return (
    <div className={"sw-shell sw-" + theme} data-theme={theme}>
      <div className="sw-container">
        <div className="sw-nav-wrap">{nav}</div>

        <section className="sw-hero">
          <div className="sw-hero-left">
            <div className="sw-eyebrow">
              <span>Visual Swipe Files</span>
              <span className="sw-dot">·</span>
              <span>{items.length} verified winners</span>
              {updated && (
                <>
                  <span className="sw-dot">·</span>
                  <span>Updated {updated}</span>
                </>
              )}
            </div>
            <h1>Proven visual posts that stop the scroll.</h1>
            <p className="sw-sub">
              Hand-screened high-craft infographics, charts, diagrams, and annotated UI
              breakdowns — X outliers ≥ 400K views ({xCount}) &amp; LinkedIn creator winners ({liCount}).
              Zero selfies, zero hotlinks.
            </p>
          </div>
          <div className="sw-hero-actions">
            <a href="/api/swipes/index.json" className="sw-json-pill" target="_blank" rel="noreferrer">
              <span className="sw-json-dot" />
              JSON API
            </a>
            <button
              type="button"
              className="sw-theme-btn"
              onClick={toggleTheme}
              aria-label={"Switch to " + (theme === "light" ? "dark" : "light") + " mode"}
            >
              {theme === "light" ? "🌙 Dark gallery" : "☀️ Light masonry"}
            </button>
          </div>
        </section>

        <div className="sw-toolbar">
          <div className="sw-pill-strip" role="tablist" aria-label="Filter by format">
            {FORMAT_FILTERS.filter((f) => f.id === "all" || (formatCounts[f.id] || 0) > 0).map((f) => (
              <button
                key={f.id}
                type="button"
                className={"sw-pill" + (format === f.id ? " active" : "")}
                onClick={() => setFormat(f.id)}
              >
                <span>{f.label}</span>
                <span className="sw-pill-count">{formatCounts[f.id] || 0}</span>
              </button>
            ))}

            <span className="sw-divider" aria-hidden="true" />

            {VIEW_MODES.filter((v) => v.id !== "all").map((v) => (
              <button
                key={v.id}
                type="button"
                className={"sw-pill sw-pill-smart" + (viewMode === v.id ? " active" : "")}
                onClick={() => setViewMode(viewMode === v.id ? "all" : v.id)}
              >
                <span className="sw-pill-ico">{v.icon}</span>
                <span>{v.label}</span>
              </button>
            ))}
          </div>

          <div className="sw-controls-right">
            <div className="sw-seg" role="group" aria-label="Filter by platform">
              {[
                { id: "all", label: "All" },
                { id: "linkedin", label: "LinkedIn" },
                { id: "x", label: "X" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={platform === p.id ? "active" : ""}
                  onClick={() => setPlatform(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="sw-search-wrap">
              <svg className="sw-search-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.8" />
                <path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                className="sw-search"
                placeholder="Search hooks, creators, tags…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search swipes"
              />
            </div>
          </div>
        </div>

        {(format !== "all" || viewMode !== "all" || platform !== "all" || query.trim()) && (
          <div className="sw-status-bar">
            <span>
              Showing <strong>{filtered.length}</strong> of {items.length} swipes
            </span>
            <button
              type="button"
              className="sw-reset-link"
              onClick={() => {
                setFormat("all");
                setViewMode("all");
                setPlatform("all");
                setQuery("");
              }}
            >
              Clear filters
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="sw-empty">
            <p>No swipes match those filters.</p>
            <button
              type="button"
              className="sw-btn-primary"
              onClick={() => {
                setFormat("all");
                setViewMode("all");
                setPlatform("all");
                setQuery("");
              }}
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="sw-masonry">
            {filtered.map((item) => {
              const badge = getOutlierBadge(item);
              const pal = AVATAR_PALETTES[hashStr(item.creator_name) % AVATAR_PALETTES.length];
              const slideIdx = cardSlides[item.id] || 0;
              const img = item.images[slideIdx] || item.images[0];
              const multi = item.images.length > 1;
              const m = item.metrics || {};
              const saveRatio = m.bookmarks_to_likes_ratio ?? m.bookmarks_to_likes;

              return (
                <article
                  key={item.id}
                  className="sw-card"
                  onClick={() => openModal(item)}
                >
                  <div className="sw-card-head">
                    <div
                      className="sw-avatar"
                      style={{ background: "linear-gradient(135deg, " + pal[0] + ", " + pal[1] + ")" }}
                      aria-hidden="true"
                    >
                      {initials(item.creator_name)}
                    </div>
                    <div className="sw-author">
                      <div className="sw-author-top">
                        <span className="sw-creator">{item.creator_name}</span>
                        <span
                          className={"sw-plat-badge sw-plat-" + item.platform}
                          title={item.platform === "linkedin" ? "LinkedIn" : "X"}
                        >
                          {item.platform === "linkedin" ? "in" : "𝕏"}
                        </span>
                      </div>
                      <div className="sw-meta-row">
                        <span className="sw-date">{fmtDate(item.published_at)}</span>
                        <span className="sw-format-chip">{formatLabel(item.format_type)}</span>
                      </div>
                    </div>
                  </div>

                  {badge && (
                    <div className="sw-badge-row">
                      <span className={"sw-outlier-pill sw-tone-" + badge.tone} title={badge.title}>
                        {badge.text}
                      </span>
                      {item.platform === "linkedin" && m.creator_median_reactions && (
                        <span className="sw-median-hint">vs {fmtNum(m.creator_median_reactions)} median</span>
                      )}
                      {item.platform === "x" && saveRatio >= 0.3 && (
                        <span className="sw-median-hint">
                          {Math.round(saveRatio * 100)}% save/like
                        </span>
                      )}
                    </div>
                  )}

                  <div className="sw-hook-wrap">
                    <p className="sw-hook">
                      {item.hook}
                      <span className="sw-more"> …more</span>
                    </p>
                  </div>

                  <div className="sw-media">
                    <img
                      src={img.public_url}
                      alt={img.alt || item.hook}
                      width={img.width || undefined}
                      height={img.height || undefined}
                      loading="lazy"
                    />
                    {multi && (
                      <>
                        <span className="sw-slide-badge">
                          {slideIdx + 1} / {item.images.length}
                        </span>
                        <button
                          type="button"
                          className="sw-slide-btn sw-slide-prev"
                          aria-label="Previous slide"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCardSlides((prev) => ({
                              ...prev,
                              [item.id]: (slideIdx - 1 + item.images.length) % item.images.length,
                            }));
                          }}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          className="sw-slide-btn sw-slide-next"
                          aria-label="Next slide"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCardSlides((prev) => ({
                              ...prev,
                              [item.id]: (slideIdx + 1) % item.images.length,
                            }));
                          }}
                        >
                          ›
                        </button>
                      </>
                    )}
                  </div>

                  <div className="sw-metrics">
                    {item.platform === "linkedin" ? (
                      <>
                        <div className="sw-metrics-left">
                          <span className="sw-react-icons" aria-hidden="true">👍❤️</span>
                          <strong>{fmtNum(m.reactions)}</strong>
                        </div>
                        <div className="sw-metrics-right">
                          <span>{fmtNum(m.comments)} comments</span>
                          {m.reposts ? <span>· {fmtNum(m.reposts)} reposts</span> : null}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="sw-metrics-left">
                          <span>👁 {fmtNum(m.views)}</span>
                          <span>♥ {fmtNum(m.likes)}</span>
                        </div>
                        <div className="sw-metrics-right">
                          <span>🔖 {fmtNum(m.bookmarks)} saves</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="sw-actions">
                    <button
                      type="button"
                      className={"sw-btn-secondary" + (copiedId === item.id ? " copied" : "")}
                      onClick={(e) => copyHook(e, item)}
                    >
                      {copiedId === item.id ? "✓ Copied" : "Copy hook"}
                    </button>
                    <button
                      type="button"
                      className="sw-btn-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(item);
                      }}
                    >
                      Inspect
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {activeItem && (
        <div
          className="sw-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={"Swipe anatomy for " + activeItem.creator_name}
          onClick={closeModal}
        >
          <div className="sw-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="sw-modal-close"
              onClick={closeModal}
              aria-label="Close modal"
            >
              ✕
            </button>

            <div className="sw-modal-grid">
              <div className="sw-modal-media">
                <button
                  type="button"
                  className="sw-zoom-trigger"
                  onClick={() => setZoomed(true)}
                  aria-label="View image full size"
                  title="Click to view full size"
                >
                  <img
                    src={activeItem.images[modalSlide]?.public_url}
                    alt={activeItem.images[modalSlide]?.alt || activeItem.hook}
                  />
                  <span className="sw-zoom-hint">⤢ Full size</span>
                </button>
                {activeItem.images.length > 1 && (
                  <div className="sw-modal-pager">
                    <button
                      type="button"
                      onClick={() =>
                        setModalSlide(
                          (s) => (s - 1 + activeItem.images.length) % activeItem.images.length
                        )
                      }
                    >
                      ← Prev
                    </button>
                    <span>
                      Slide {modalSlide + 1} of {activeItem.images.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setModalSlide((s) => (s + 1) % activeItem.images.length)}
                    >
                      Next →
                    </button>
                  </div>
                )}
              </div>

              <div className="sw-modal-body">
                <div className="sw-card-head">
                  <div
                    className="sw-avatar"
                    style={{
                      background:
                        "linear-gradient(135deg, " +
                        AVATAR_PALETTES[hashStr(activeItem.creator_name) % AVATAR_PALETTES.length][0] +
                        ", " +
                        AVATAR_PALETTES[hashStr(activeItem.creator_name) % AVATAR_PALETTES.length][1] +
                        ")",
                    }}
                  >
                    {initials(activeItem.creator_name)}
                  </div>
                  <div className="sw-author">
                    <div className="sw-author-top">
                      <span className="sw-creator">{activeItem.creator_name}</span>
                      <span className={"sw-plat-badge sw-plat-" + activeItem.platform}>
                        {activeItem.platform === "linkedin" ? "in" : "𝕏"}
                      </span>
                    </div>
                    <div className="sw-meta-row">
                      <span className="sw-date">{fmtDate(activeItem.published_at)}</span>
                      <span className="sw-format-chip">{formatLabel(activeItem.format_type)}</span>
                    </div>
                  </div>
                </div>

                {(() => {
                  const b = getOutlierBadge(activeItem);
                  return b ? (
                    <div className="sw-badge-row" style={{ marginTop: 12 }}>
                      <span className={"sw-outlier-pill sw-tone-" + b.tone} title={b.title}>
                        {b.text}
                      </span>
                      <span className="sw-median-hint">{b.title}</span>
                    </div>
                  ) : null;
                })()}

                {(() => {
                  const op = openingLines(activeItem);
                  return (
                    <div className="sw-modal-section sw-hook-box">
                      <div className="sw-sec-head">
                        <span className="sw-sec-label">Opening lines</span>
                        <button
                          type="button"
                          className="sw-mini-copy"
                          onClick={(e) => copyHook(e, { id: activeItem.id, hook: op.hook })}
                        >
                          {copiedId === activeItem.id ? "✓ Copied" : "Copy hook"}
                        </button>
                      </div>
                      <p className="sw-hook-full">
                        <span className="sw-line-tag">Hook</span>
                        <span>{op.hook}</span>
                      </p>
                      {op.second && (
                        <p className="sw-second-full">
                          <span className="sw-line-tag">Second line</span>
                          <span>{op.second}</span>
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div className="sw-modal-section sw-post-section">
                  <div className="sw-sec-head">
                    <span className="sw-sec-label">Full post</span>
                    <button
                      type="button"
                      className={"sw-mini-copy" + (copiedFullId === activeItem.id ? " copied" : "")}
                      onClick={(e) => copyFull(e, activeItem)}
                    >
                      {copiedFullId === activeItem.id ? "✓ Copied full post" : "Copy full post"}
                    </button>
                  </div>
                  <div className="sw-verbatim">{activeItem.full_text}</div>
                </div>

                <div className="sw-modal-section sw-why-box">
                  <span className="sw-sec-label">Why it worked</span>
                  <p>{activeItem.why_it_works}</p>
                </div>

                <div className="sw-modal-section">
                  <span className="sw-sec-label">Verified metrics</span>
                  <div className="sw-stat-grid">
                    {activeItem.platform === "x" ? (
                      <>
                        <div className="sw-stat">
                          <span>Views</span>
                          <strong>{activeItem.metrics?.views?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Likes</span>
                          <strong>{activeItem.metrics?.likes?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Bookmarks</span>
                          <strong>{activeItem.metrics?.bookmarks?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Save / Like</span>
                          <strong>
                            {activeItem.metrics?.bookmarks_to_likes != null
                              ? Math.round(activeItem.metrics.bookmarks_to_likes * 100) + "%"
                              : "—"}
                          </strong>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="sw-stat">
                          <span>Reactions</span>
                          <strong>{activeItem.metrics?.reactions?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Comments</span>
                          <strong>{activeItem.metrics?.comments?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Reposts</span>
                          <strong>{activeItem.metrics?.reposts?.toLocaleString() ?? "—"}</strong>
                        </div>
                        <div className="sw-stat">
                          <span>Outlier</span>
                          <strong>
                            {activeItem.metrics?.outlier_multiplier != null
                              ? activeItem.metrics.outlier_multiplier + "×"
                              : "—"}
                          </strong>
                        </div>
                      </>
                    )}
                  </div>
                  {activeItem.metrics?.threshold_note && (
                    <p className="sw-note">{activeItem.metrics.threshold_note}</p>
                  )}
                </div>

                {activeItem.tags?.length > 0 && (
                  <div className="sw-tags">
                    {activeItem.tags.map((t) => (
                      <span key={t} className="sw-tag">
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                <div className="sw-modal-foot">
                  <button
                    type="button"
                    className={"sw-btn-secondary" + (copiedFullId === activeItem.id ? " copied" : "")}
                    onClick={(e) => copyFull(e, activeItem)}
                  >
                    {copiedFullId === activeItem.id ? "✓ Copied" : "Copy full post"}
                  </button>
                  <a
                    href={activeItem.post_url}
                    target="_blank"
                    rel="noreferrer"
                    className="sw-btn-primary"
                  >
                    Open original post ↗
                  </a>
                  <button type="button" className="sw-btn-secondary" onClick={closeModal}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeItem && zoomed && (
        <div
          className="sw-zoom-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Full-size image"
          onClick={() => setZoomed(false)}
        >
          <button
            type="button"
            className="sw-zoom-close"
            onClick={() => setZoomed(false)}
            aria-label="Close full-size image"
          >
            ✕
          </button>
          <img
            className="sw-zoom-img"
            src={activeItem.images[modalSlide]?.public_url}
            alt={activeItem.images[modalSlide]?.alt || activeItem.hook}
            onClick={(e) => e.stopPropagation()}
          />
          {activeItem.images.length > 1 && (
            <div className="sw-zoom-pager" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() =>
                  setModalSlide((s) => (s - 1 + activeItem.images.length) % activeItem.images.length)
                }
              >
                ← Prev
              </button>
              <span>
                {modalSlide + 1} / {activeItem.images.length}
              </span>
              <button
                type="button"
                onClick={() => setModalSlide((s) => (s + 1) % activeItem.images.length)}
              >
                Next →
              </button>
            </div>
          )}
          <a
            className="sw-zoom-open"
            href={activeItem.images[modalSlide]?.public_url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            Open original file ↗
          </a>
        </div>
      )}
    </div>
  );
}
