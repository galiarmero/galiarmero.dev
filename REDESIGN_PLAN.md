# Homepage Redesign Plan — galiarmero.dev (v2)

A step-by-step plan for redesigning the homepage of galiarmero.dev:
minimalist, sidebar-based layout inspired by brittanychiang.com (look & feel
only), built with Astro, deployed on Netlify, with the current site preserved
as a frozen archive at **v1.galiarmero.dev**.

---

## 1. Goals

- **New homepage** at `https://galiarmero.dev/` — clean, minimalist,
  desktop = fixed left sidebar (name, tagline, nav) + scrolling content on
  the right; responsive on all devices.
- **Old homepage (whole old site) still accessible** at
  `https://v1.galiarmero.dev/` — frozen snapshot of today's site.
- **Keep**: Astro, Netlify, logo & icons, colors, fonts, content, SEO meta
  tags, smooth scrolling, active-section highlighting via IntersectionObserver.
- **Preserve git blame** for all old files (see §4).

## 2. Non-goals

- No redesign of `/blog`, `/blog/[...]`, `/puzzle-scores`, `/cards`, or 404 —
  they keep their current design and URL structure on the main domain.
- No content changes — same profile, socials, posts, teasers, contact copy.
- No new framework — new homepage is Astro + a small vanilla JS script
  (no React island on the homepage).

## 3. Decisions locked in

| Topic | Decision |
|---|---|
| Repo structure | **`v1` branch snapshot** — freeze today's site on a `v1` branch; build the new homepage on `main` |
| v1 scope | Full old-site snapshot (homepage + blog + puzzle scores), frozen at split date |
| v1 SEO | `noindex, nofollow` on the whole v1 site |
| New homepage tech | Astro components + vanilla JS (scrollspy + reveal animations) |
| Old flourishes | Hero sidelines (SCROLL + social rail) and bottom tick markers are dropped — the sidebar nav replaces both (socials live in the sidebar; nav highlights the active section) |
| site-data | One file per branch: `main`'s `site-data.yml` evolves for the new homepage; the `v1` branch keeps the original untouched |

### URL map after launch

| URL | Source | Content |
|---|---|---|
| `https://galiarmero.dev/` | `main` branch (production) | **New** homepage |
| `https://galiarmero.dev/blog`, `/blog/*`, `/puzzle-scores/*`, `/404` | `main` branch | Unchanged pages, current design |
| `https://v1.galiarmero.dev/*` | `v1` branch (Netlify branch deploy) | Frozen old site, `noindex` |

### Branch model

```
main ──────●──────────────●────────────●──────→  (new homepage work)
            │              │            │
            │              redesign branch (feature branch, merged at launch)
            │
            └─→ v1  (branch created at today's main; one noindex commit,
                    then locked forever — the frozen archive)
```

- `v1` is created **before** any redesign work, so it contains today's site
  byte-for-byte (except one small noindex commit).
- Every old file stays at its **exact current path** on `v1` → GitHub blame on
  the `v1` branch is identical to today's, forever.

---

## 4. Git & blame ground rules

Verified facts that this plan relies on:

1. **Blame is per-line.** Editing a file only re-blames the lines you touch.
   Additive edits (e.g. one `<meta>` tag) leave the rest of the file's blame
   intact.
2. **`git blame` follows whole-file renames** — but only when a move is a
   *pure rename commit* (no content changes). Rename + edit in one commit
   resets history. GitHub's blame view is less dependable than the CLI here.
3. Therefore: **we never move or rewrite old files on the branch where their
   blame must be preserved.** The `v1` branch gets exactly one small commit
   (added lines only), then is locked.
4. On `main`, old homepage files will be deleted when the redesign lands.
   That does not lose history: their full per-line blame remains viewable on
   the `v1` branch, and `git log --follow <path>` still works locally.
5. The only file on `main` that gets fully rewritten is `src/pages/index.astro`
   (the root URL must become the new homepage). Its fresh blame on `main`
   is the accepted trade-off; the old version's blame lives on `v1`.

---

## 5. Phase 0 — Freeze the v1 snapshot

> Do this **first**, before touching anything on `main`, so the archive
> exists while galiarmero.dev still serves the old design.

### Step 0.1 — Create the `v1` branch

```bash
git checkout main
git pull
git checkout -b v1
git push -u origin v1
```

**Expected output**

- `v1` branch visible on GitHub.
- `git diff main v1` → empty (identical trees).
- Opening any file (e.g. `src/components/homepage/Homepage.jsx`) on the `v1`
  branch and clicking **Blame** shows exactly the same history as today.

### Step 0.2 — noindex + v1 domain commit (the only commit `v1` ever gets)

Edit two files **on the `v1` branch** (additive changes only):

1. `src/layouts/BaseLayout.astro` — inside `<head>`, after the description
   meta tag, add unconditionally (the whole v1 site is a duplicate archive):

   ```html
   <meta name="robots" content="noindex, nofollow" />
   ```

2. `src/config/site-data.yml` — change two values:

   ```yaml
   siteBaseUrl: https://v1.galiarmero.dev
   nakedDomain: v1.galiarmero.dev
   ```

   (All nav links in the old site are relative — `/blog`, `/#about`, etc. —
   so they work unchanged on the v1 subdomain. Nothing else to touch.)

Optional: remove the Ackee `<script>` block from `BaseLayout.astro` on `v1`
if you don't want archive traffic in analytics. Skip if unsure.

Commit (on `v1`):

```bash
git add -A
git commit -m "archive: noindex the v1 snapshot and point siteBaseUrl at v1.galiarmero.dev"
git push
```

**Expected output**

- `npm run build && grep -l "noindex" dist/index.html` → match (build works,
  tag present locally).
- `git diff main v1 --stat` → 1–2 files changed, additions only.
- Blame on the two touched files: only the new/changed lines point at this
  commit; all other lines keep their original history.

### Step 0.3 — Lock the `v1` branch

On GitHub: **Settings → Branches → Add branch ruleset** for `v1` → enable
**Lock branch** (read-only, prevents pushes and deletion; unlock explicitly if
it ever needs a change).

**Expected output**

- Branch list shows `v1` with a lock icon.
- `git push origin v1` from a local clone → rejected.

### Step 0.4 — Tag the v1 era (optional but recommended)

The branch is required (Netlify builds from branches), but a tag/release is
a good *complement*: it is an immutable, human-friendly marker of where the
v1 era ended, it anchors the snapshot even if the branch were ever deleted,
and it provides a downloadable source archive independent of git.

`main` still sits at its last pre-archive commit at this point, so:

```bash
git checkout main
git tag -a v1.0.0 -m "Final state of the v1 design (archived at https://v1.galiarmero.dev)"
git push origin v1.0.0
```

Then on GitHub: **Releases → Draft a new release** → choose tag `v1.0.0` →
title "v1 design — final state" → notes linking to
`https://v1.galiarmero.dev/` and the `v1` branch. Optionally protect the tag
(**Settings → Tags → Tag protection rule**) so it can't be deleted or moved.

Note: the tag points at the *pure* pre-archive commit (without the noindex
commit) — i.e., exactly the site as it lived on galiarmero.dev during the
v1 era. The noindex/archive tweaks live only on the `v1` branch.

**Expected output**

- Releases page shows the v1 era with an auto-generated source zip/tar.
- Blame at the tag works, e.g.
  `…/blame/v1.0.0/src/components/homepage/Homepage.jsx`.
- The commit is anchored twice: once by the locked branch, once by the tag.

---

## 6. Phase 1 — Serve v1.galiarmero.dev (Netlify)

Netlify branch subdomains are available on **all plans**. The one-click
branch subdomain requires the site's primary domain to be on **Netlify DNS**;
if galiarmero.dev uses external DNS, use Path B.

### Path A — galiarmero.dev is on Netlify DNS

1. Existing site → **Site configuration → Build & deploy → Branch deploys**
   → "Let me select branches" → add `v1` (also add `redesign` later for
   Phase 2 previews).
2. Wait for the `v1` branch deploy to finish.
3. **Domain management → Branch subdomains → New subdomain** → pick the `v1`
   branch → creates `v1.galiarmero.dev` with automatic HTTPS.

**Expected output**

- `https://v1.galiarmero.dev/` serves the old homepage exactly as today.
- `curl -s https://v1.galiarmero.dev/ | grep robots` → shows `noindex`.
- `https://v1.galiarmero.dev/blog` and `/puzzle-scores` work.

### Path B — external DNS (e.g. domain managed elsewhere)

1. Netlify → **Add new site → Import an existing project** → pick the
   `galiarmero/galiarmero.dev` repo.
2. Set that site's **production branch** to `v1`
   (Site configuration → Continuous deployment → Production branch).
   Build command `npx astro build`, publish `dist` (from `netlify.toml`).
3. Site configuration → **Domain management → Add domain** →
   `v1.galiarmero.dev`.
4. At the DNS provider: add `CNAME v1 → <new-site-name>.netlify.app`.
5. Re-add env vars (`ACKEE_SERVER_URL`, `ACKEE_DOMAIN_ID`) only if you want
   analytics on v1.

**Expected output**

- Same three checks as Path A pass.
- Netlify auto-provisions the Let's Encrypt certificate for the subdomain.

### Verification gate (end of Phase 1)

- [ ] Old homepage fully browsable at `https://v1.galiarmero.dev/`
      (hero, about, posts, contact, burger menu, blog, puzzle scores).
- [ ] `noindex` present on v1 pages.
- [ ] galiarmero.dev still serves the old design, untouched.
- [ ] `v1` branch locked on GitHub.

---

## 7. Phase 2 — Build the new homepage (`redesign` branch)

Work on a feature branch so `main` keeps serving the old site until launch,
and every push gets a Netlify branch-deploy preview
(`redesign--<site>.netlify.app`).

Tip for side-by-side comparison while developing:

```bash
git worktree add ../galiarmero-v1 v1   # old site in a separate folder
cd ../galiarmero-v1 && npm install && npx astro dev  # runs at :4321
```

### Step 2.0 — Create the branch

```bash
git checkout main && git checkout -b redesign
```

**Expected output**: clean feature branch; Netlify branch deploy builds it
(add `redesign` to selected branches, Phase 1 Path A — or it's automatic on
Path B's site only after launch; local dev is the primary loop meanwhile).

### Step 2.1 — Extend `src/config/site-data.yml` (additive only)

Add a new top-level key for the sidebar (existing keys stay for the
blog/puzzle pages, which still use `menuOptions`):

```yaml
homeNav:
  sections:
    - { id: about, title: About }
    - { id: latestBlogPosts, title: Latest Posts }
    - { id: contact, title: Contact }
  siteLinks:
    - { title: Blog, link: /blog }
    - { title: Puzzle Scores, link: /puzzle-scores }
```

Also update `menuOptions`' `Home` link semantics if desired (labels/titles
are freely tweakable later — this is the new homepage's own data set; the
original lives on `v1`).

**Expected output**: `site-data.yml` gains one block; existing lines
untouched (blame intact); `npx astro build` still passes.

### Step 2.2 — New components: `src/components/home/`

Create (all new files — nothing old is moved or modified):

```
src/components/home/
├── Sidebar.astro          # desktop sidebar (≥992px): logo, greeting,
│                          #   name, tagline, section nav (scrollspy targets),
│                          #   site links, social icons, copyright at bottom
├── MobileNav.astro        # <992px: fixed top bar (logo + burger) +
│                          #   full-screen overlay menu (nav + socials)
├── SectionHeading.astro   # h2 with the double accent underline (ported look)
├── Hero.astro             # greeting (mono, accent), name., tagline
├── AboutSection.astro     # intro, body, tech skills list, closing
├── LatestPosts.astro      # grid of up to 6 post cards + "View More" button
├── ContactSection.astro   # "Get In Touch" + copy + "Say Hello" mailto button
└── HomeFooter.astro        # slim end-of-content footer (Astro · Netlify,
                           #   crafted-by link, copyright)
```

Markup sketch (desktop):

```
<aside class="home-sidebar">            <!-- position: fixed, left -->
  logo (existing SVG)                  <!-- click → scroll to top / "/" -->
  <p class="home-greeting">Hi, I am</p>
  <h2 class="home-name">Gali Armero<span class="accent-dot">.</span></h2>
  <p class="home-tagline">I love building things that simplify.</p>
  <nav class="home-nav">
    <a href="#about"          data-nav-link>01. About</a>
    <a href="#latestBlogPosts" data-nav-link>02. Latest Posts</a>
    <a href="#contact"        data-nav-link>03. Contact</a>
  </nav>
  <div class="home-nav-site-links"> Blog · Puzzle Scores </div>
  <div class="home-socials"> github · linkedin (visible ones only) </div>
  <footer> © 2026 </footer>
</aside>
<div class="home-content">             <!-- margin-left: sidebar width -->
  <main>
    <section id="hero" data-nav-section> … </section>
    <section id="about" data-nav-section> … </section>
    <section id="latestBlogPosts" data-nav-section> … </section>
    <section id="contact" data-nav-section> … </section>
    <HomeFooter />
  </main>
</div>
<MobileNav />                          <!-- hidden ≥992px -->
```

Behavior notes, ported 1:1 from the old code so nothing is lost:

- Social links: filter `isHidden` (github + linkedin visible today).
- Contact button: `mailto:hi@galiarmero.dev` (same as old `Contact.jsx`).
- View More button: link to `/blog`.
- Post cards: same data as today — title, `datePublished` (DD MMMM YYYY),
  `calculateTimeToRead`, teaser; 6 latest posts (same sort/slice as current
  `index.astro`).
- About markup: same `paragraphify`-style paragraphs; keep the inline links
  in `aboutBody`/`aboutClosing` (Canaman, puzzle-scores, `#latestBlogPosts`)
  and the two-column tech-skills list with the `◦` accent bullets.

**Expected output**: `npx astro dev` renders static versions of all sections
with content parity; no JS yet (nav not highlighted, no animations).

### Step 2.3 — Interaction script: `src/scripts/home.js` (vanilla)

One module, loaded via Astro's bundled `<script>` from `index.astro`. Three
responsibilities:

1. **Scrollspy** — IntersectionObserver over `[data-nav-section]`
   (thresholds `0, 0.1, … 1`, same array as today). Compute the visible
   section with the same heuristics as the old `Homepage.jsx`:

   | Visible pair | Pick |
   |---|---|
   | hero + about | `about` if its ratio ≥ 0.2, else hero |
   | about + latestBlogPosts | `latestBlogPosts` if its ratio ≥ 0.1, else about |
   | latestBlogPosts + contact | `contact` if its ratio ≥ 0.3, else latestBlogPosts |

   Then toggle `.is-active` on the matching `[data-nav-link]` (accent color;
   `hero` → no active item). This is the sidebar replacement for the old
   bottom tick markers.

2. **Reveal animations** — second IntersectionObserver adds
   `.has-appeared` to `[data-reveal]` elements once visible; CSS handles
   `opacity 0→1`, `translateY(40px→0)`, staggered via `transition-delay`.
   Hero items appear on page load with the old stagger
   (200 / 350 / 500 ms) instead of via observer.

3. **Mobile menu** — burger toggles the overlay (`aria-expanded`,
   body scroll-lock while open, close on link click and on
   resize ≥ 992px — same behavior as the old `Header.jsx`).

   Also: respect `prefers-reduced-motion` (skip transitions), and close
   the overlay on `Escape`.

**Expected output**: on desktop, scrolling highlights the current nav item;
sections fade up as they enter; on mobile the burger opens/closes the
overlay; no React is shipped to the homepage.

### Step 2.4 — Styles: `src/styles/home.css`

One new stylesheet (old `homepage.css` stays for now; it is deleted in
Phase 3). Reuse the existing theme via CSS variables already emitted by
`BaseLayout` (`--bgColor`, `--accentColor`, `--headingColor`,
`--textColor`, `--transitionTiming`, …) — no new colors, no new fonts.

Key rules:

```
≥992px (existing "media9" breakpoint):
  .home-sidebar { position: fixed; inset: 0 auto 0 0;
                  width: clamp(240px, 25vw, 320px);
                  display: flex; flex-direction: column;
                  padding: 3rem 2.5rem; }
  .home-content { margin-left: var(sidebar width);
                  max-width: 1000px; padding: 0 24–48px; }
  .home-nav a::before { content: "01." ... }   /* mono numbers, accent */
  .home-nav a.is-active, :hover { color: var(--accentColor); }
  sections { padding: 100px 0; }               /* generous, airy */
<992px:
  .home-sidebar { display: none; }
  .mobile-top-bar { position: fixed; top: 0; height: 75px; }
  .mobile-menu-overlay { slide-down, var(--lighterBgColor); }
```

Port from `homepage.css` (keep class names where 1:1 so visual parity is
easy to check): `.hp-section-heading` (double accent underline),
`.hp-button`, `.hp-card` family, `.tech-skills-list`, `.bullet-item`.

New (small) additions: `:focus-visible` outlines (fixes the old
"no focus indicator" issue from FUTURE_IMPROVEMENTS.md),
`prefers-reduced-motion` reset, and `scroll-margin-top` on sections so
anchor jumps clear the mobile top bar.

**Expected output**: full responsive layout —
320px, 480px, 768px (top bar + overlay), 992px+ (sidebar), 1200px+,
1440px+ (content no longer stretches edge-to-edge, max-width caps it).

### Step 2.5 — Rewrite `src/pages/index.astro`

Replace the React island with the new Astro layout. Keep `BaseLayout` props
**identical** (SEO payload unchanged):

```
pageTitle   = `${profile.name} · ${profile.title}`
title       = profile.name
description = profile.briefBio
pageUrl     = siteBaseUrl
sharingCard = `${siteBaseUrl}/images/sharing-card.png`
sharingAlt  = greeting + name + tagline
scrollBehavior = "smooth"
```

Post query stays the same (`getCollection("blog")`, sort by date desc,
slice 6, `calculateTimeToRead`). Import `home.css` instead of
`homepage.css`/`header.css`.

**Expected output**: `npx astro build && npx astro preview` serves the new
homepage at `/` with correct title/meta; blog and puzzle pages unchanged;
`dist/` no longer contains React island JS on the homepage route.

### Step 2.6 — SEO polish (small, additive)

- `src/layouts/BaseLayout.astro`: emit the standard
  `<meta name="description">` when `description` is set (already listed in
  FUTURE_IMPROVEMENTS.md; one added line, blame-safe).
- Keep everything else as-is (OG/Twitter tags, favicon set, font preloads,
  `theme-color`, canonical homepage URL `https://galiarmero.dev/`).

**Expected output**: view-source shows a complete, valid `<head>`;
Twitter/OG card preview tools render the existing sharing card.

---

## 8. Phase 3 — Remove old homepage code from `main`

Only after the redesign branch is visually done (Phase 4 QA can also run
before this cleanup — order is flexible; do it before merging to keep the
merge clean).

Delete homepage-only files (their history remains on the locked `v1`
branch — that is the point of the archive):

```
src/components/homepage/Homepage.jsx
src/components/homepage/Hero.jsx
src/components/homepage/About.jsx
src/components/homepage/LatestBlogPosts.jsx
src/components/homepage/Contact.jsx
src/components/homepage/SectionMarkers.jsx
src/components/homepage/SectionHeading.jsx
src/components/homepage/PostPreview.jsx
src/components/homepage/Footer.jsx
src/components/homepage/Loader.jsx        (already dead code)
src/hooks/usePageHasBeenVisible.js       (only used by Homepage.jsx)
src/config/settings.js                   (already unused — verify first)
src/styles/homepage.css                  (only imported by old index.astro)
src/styles/header.css?                   NO — keep! blog.astro and
                                         puzzle pages import it
```

**Keep** (used by blog/puzzle pages via `BlogPageHeader`/`PuzzlePageHeader`):
`Header.jsx`, `NavList.jsx`, `NavOverlay.jsx`, `SliderBurger.jsx`,
`Logo.jsx`, `IconLink.jsx`, `Footer.astro`, `PostPreview.astro`, `header.css`.

Verify each deletion with a grep for its import path first.

**Expected output**

- `grep -r "components/homepage" src/pages src/components` → only the six
  shared files remain, imported by `BlogPageHeader.jsx` /
  `PuzzlePageHeader.jsx`.
- `npm run build` passes; blog + puzzle pages render identically.
- `npm run check-format` passes (CI green).

---

## 9. Phase 4 — QA checklist

Run on the `redesign` branch (local `npm run build && npx astro preview`,
plus the Netlify branch-deploy preview URL).

**Responsive / layout**

- [ ] 320px → 480px: top bar + burger, stacked sections, no horizontal
      overflow.
- [ ] 768px: menu overlay slides, socials visible inside it.
- [ ] 992px+: sidebar fixed & never scrolls; content scrolls normally;
      sidebar fills full height; copyright pinned to sidebar bottom.
- [ ] 1440px+: content area capped by max-width, left-aligned next to
      sidebar (no dead right margin mirroring bchiang's feel).

**Behavior**

- [ ] Scrollspy: nav item highlights as each section becomes current
      (incl. the boundary heuristics between hero/about, about/posts,
      posts/contact).
- [ ] Clicking a nav item smooth-scrolls to the section (and clears the
      mobile top bar — check `scroll-margin-top`).
- [ ] Burger: opens, closes on link click / resize ≥992px / Escape;
      `aria-expanded` reflects state; body scroll locked while open.
- [ ] Reveal animations fire once; hero staggers on load.
- [ ] `prefers-reduced-motion`: no transitions.
- [ ] Keyboard: Tab through nav/socials/buttons shows `:focus-visible`
      outlines.

**Content parity (nothing lost)** — compare against
`https://v1.galiarmero.dev/` side by side:

- [ ] Greeting, name, tagline.
- [ ] About: intro, body (with working inline links), tech skills,
      closing (links to `/puzzle-scores` and `#latestBlogPosts` work).
- [ ] Latest posts: 6 cards, correct dates, time-to-read, teasers;
      "View More" → `/blog`.
- [ ] Contact copy + "Say Hello" → `mailto:hi@galiarmero.dev`.
- [ ] Footer: Built with Astro · Hosted on Netlify, crafted-by repo link,
      copyright year.
- [ ] Social links: visible set only (github, linkedin).
- [ ] Logo + favicon + sharing card unchanged.

**SEO / perf**

- [ ] Title/description/OG/Twitter tags match the old homepage's.
- [ ] `<meta name="description">` present (new).
- [ ] Lighthouse (mobile + desktop): Performance/SEO/Best Practices ≥ the
      current homepage's baseline; Accessibility improved (focus styles).
- [ ] `npm run check-format` green → CircleCI green.

---

## 10. Phase 5 — Launch

1. Merge `redesign` → `main` (delete the feature branch after).
2. Watch the Netlify production deploy.
3. Post-deploy verification:
   - [ ] `https://galiarmero.dev/` → new homepage.
   - [ ] `https://v1.galiarmero.dev/` → old homepage still perfect; still
         `noindex`; branch still locked.
   - [ ] Blog listing, a blog post, puzzle scores, 404 page all work on the
         main domain.
   - [ ] Fetch `https://galiarmero.dev/` as Google (Search Console) —
         homepage URL is unchanged, so indexing carries over.
4. In a few weeks, confirm Google has dropped v1 URLs from the index
   (`site:v1.galiarmero.dev` → expect no results).

**Rollback plan**: if anything is wrong post-merge, `git revert` the merge
commit on `main` — the old site rebuilds and redeploys automatically. The
v1 archive is always there as reference.

---

## 11. Future work (explicitly out of scope now)

- Redesign blog/puzzle pages to match the new homepage (a "v3" of inner
  pages; v1 archive unaffected either way).
- Cherry-pick future blog-post commits onto `v1` if the *archive's* post
  list should ever stay fresh (optional; default = frozen).
- `astro-icon` migration, `react-share` removal, sitemap — see
  `FUTURE_IMPROVEMENTS.md`.

## Appendix — Design reference (bchiang → our tokens)

| bchiang element | Our implementation |
|---|---|
| Fixed left sidebar, full height | `position: fixed`, width `clamp(240px, 25vw, 320px)`, bg `var(--bgColor)` |
| Name + tagline block at top | Existing logo SVG + `profile.greeting/name/tagline` |
| Numbered nav (01. …) | `JetBrainsMono-Regular`, numbers in `var(--accentColor)` |
| Active section highlighting | Scrollspy script (Step 2.3), `.is-active` in accent |
| Content max-width ~1000px | Same; left-aligned, generous `100px` section padding |
| Headings with accent | Keep current Gilroy-ExtraBold + double underline style |
| Colors / fonts / easing | Unchanged: `themes.js` palette, Gilroy/ClearSans/JetBrainsMono, existing `--transitionTiming` |
| Mobile: fixed header + full-screen menu | Top bar 75px + overlay (same patterns as current site) |
