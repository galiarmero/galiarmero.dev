// Homepage v2 interactions: hero entrance, reveal-on-scroll, sidebar
// scrollspy, and the mobile menu. Plain DOM APIs — no framework.

const MOBILE_BREAKPOINT = 1024
const SECTION_IDS = ["hero", "about", "latestBlogPosts", "contact"]
const SPY_THRESHOLDS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]
const HERO_DELAYS = [200, 350, 500]

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches

// BaseLayout sets scroll-behavior inline on <html>; clear it when the user
// prefers reduced motion (an inline style would beat the CSS media query).
if (prefersReducedMotion) {
  document.documentElement.style.scrollBehavior = "auto"
}

// Reveal styles only hide content when JS is available, so the page stays
// fully visible without JavaScript.
document.documentElement.classList.add("js")

/* ---------------------------------- Hero ---------------------------------- */

const heroItems = Array.from(document.querySelectorAll('[data-reveal="load"]'))
heroItems.forEach((item, index) => {
  window.setTimeout(
    () => item.classList.add("has-appeared"),
    prefersReducedMotion ? 0 : HERO_DELAYS[index % HERO_DELAYS.length]
  )
})

/* ---------------------------- Reveal on scroll ---------------------------- */

const revealTargets = document.querySelectorAll(
  "[data-reveal]:not([data-reveal='load'])"
)

if (prefersReducedMotion) {
  revealTargets.forEach((element) => element.classList.add("has-appeared"))
} else {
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
// Mirrors the heuristics of the v1 homepage: pick the "current" section from
// the observed intersection ratios, with tie-breakers for section
// boundaries. The matching sidebar/overlay nav link gets .is-active.

const sections = Array.from(document.querySelectorAll("[data-nav-section]"))
const navLinks = Array.from(document.querySelectorAll("[data-nav-link]"))
const sectionRatios = SECTION_IDS.reduce(
  (ratios, id) => ({ ...ratios, [id]: 0 }),
  {}
)
let currentSection = "hero"

const updateActiveSection = () => {
  const visible = SECTION_IDS.filter((id) => sectionRatios[id] > 0)

  let next = currentSection
  if (visible.length === 1) {
    next = visible[0]
  } else if (visible.includes("hero") && visible.includes("about")) {
    next = sectionRatios.about >= 0.2 ? "about" : "hero"
  } else if (visible.includes("about") && visible.includes("latestBlogPosts")) {
    next = sectionRatios.latestBlogPosts >= 0.1 ? "latestBlogPosts" : "about"
  } else if (
    visible.includes("latestBlogPosts") &&
    visible.includes("contact")
  ) {
    next = sectionRatios.contact >= 0.3 ? "contact" : "latestBlogPosts"
  }

  if (next === currentSection) return

  currentSection = next
  navLinks.forEach((link) => {
    link.classList.toggle("is-active", link.dataset.navLink === next)
  })
}

if (sections.length > 0) {
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        sectionRatios[entry.target.dataset.navSection] = entry.intersectionRatio
      })
      updateActiveSection()
    },
    { threshold: SPY_THRESHOLDS }
  )

  sections.forEach((section) => spy.observe(section))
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
