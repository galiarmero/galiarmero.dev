// Homepage v2 interactions: reveal-on-scroll, sidebar scrollspy, and the
// mobile menu. Plain DOM APIs — no framework.

const MOBILE_BREAKPOINT = 1024
const SPY_THRESHOLDS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches

// BaseLayout sets scroll-behavior inline on <html>; clear it when the user
// prefers reduced motion (an inline style would beat the CSS media query).
if (prefersReducedMotion) {
  document.documentElement.style.scrollBehavior = "auto"
}

// Reveal styles only hide content when JS is available (index.astro adds the
// `js` class inline before first paint), so the page stays fully visible
// without JavaScript.

/* ---------------------------- Reveal animations --------------------------- */

const loadRevealItems = Array.from(
  document.querySelectorAll('[data-reveal="load"]')
)
const revealTargets = document.querySelectorAll(
  '[data-reveal]:not([data-reveal="load"])'
)
const LOAD_REVEAL_DELAYS = [200, 350, 500]

if (prefersReducedMotion) {
  loadRevealItems.forEach((element) => element.classList.add("has-appeared"))
  revealTargets.forEach((element) => element.classList.add("has-appeared"))
} else {
  loadRevealItems.forEach((element, index) => {
    window.setTimeout(
      () => element.classList.add("has-appeared"),
      LOAD_REVEAL_DELAYS[index % LOAD_REVEAL_DELAYS.length]
    )
  })

  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("has-appeared")
          observer.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.2 }
  )

  revealTargets.forEach((element) => revealObserver.observe(element))
}

/* -------------------------------- Scrollspy ------------------------------- */
// The IntersectionObserver tells us when sections cross the viewport; the
// active section is the last one whose top has crossed 35% of the viewport
// height (or the last section once scrolled to the bottom). Using the top
// offset instead of intersection ratios keeps this accurate when a section
// is shorter than the viewport.

const sections = Array.from(document.querySelectorAll("[data-nav-section]"))
// Section order comes from the DOM/site-data, so adding a section to the
// homepage only requires adding it to homeNav.sections.
const SECTION_IDS = sections.map((section) => section.dataset.navSection)
const navLinks = Array.from(document.querySelectorAll("[data-nav-link]"))
let currentSection = ""

const updateActiveSection = () => {
  const referenceLine = window.innerHeight * 0.35
  const atBottom =
    window.innerHeight + window.scrollY >=
    document.documentElement.scrollHeight - 2

  let next = SECTION_IDS[0]
  if (atBottom) {
    next = SECTION_IDS[SECTION_IDS.length - 1]
  } else {
    for (const id of SECTION_IDS) {
      const section = document.getElementById(id)
      if (section && section.getBoundingClientRect().top <= referenceLine) {
        next = id
      }
    }
  }

  if (next === currentSection) return

  currentSection = next
  navLinks.forEach((link) => {
    link.classList.toggle("is-active", link.dataset.navLink === next)
  })
}

if (sections.length > 0) {
  const spy = new IntersectionObserver(updateActiveSection, {
    threshold: SPY_THRESHOLDS,
  })
  sections.forEach((section) => spy.observe(section))

  window.addEventListener("scroll", updateActiveSection, { passive: true })
  window.addEventListener("resize", updateActiveSection)
  updateActiveSection()
}

/* ------------------------------- Mobile menu ------------------------------ */

const burger = document.querySelector("[data-burger]")
const overlay = document.querySelector("[data-menu-overlay]")
let isMenuOpen = false

const setMenu = (open) => {
  if (!burger || !overlay) return
  isMenuOpen = open
  overlay.classList.toggle("menu-open", open)
  burger.setAttribute("aria-expanded", String(open))
  document.body.classList.toggle("no-scroll", open)
}

if (burger && overlay) {
  burger.addEventListener("click", () => setMenu(!isMenuOpen))

  overlay.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenu(false))
  })

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isMenuOpen) setMenu(false)
  })

  window.addEventListener("resize", () => {
    if (window.innerWidth >= MOBILE_BREAKPOINT && isMenuOpen) setMenu(false)
  })
}
