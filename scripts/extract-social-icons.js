#!/usr/bin/env node
// One-time scaffolding tool for the v2 homepage: extracts the inline SVG
// path data for the social link icons from react-icons/fa (Font Awesome 5
// Free) and writes it into src/components/home/SocialIcons.astro, so the
// new homepage ships plain inline SVGs instead of react-icons.
//
// Usage: node scripts/extract-social-icons.js

const { readFileSync, writeFileSync } = require("fs")
const path = require("path")

const ICONS = {
  github: "FaGithub",
  linkedin: "FaLinkedinIn",
  stackoverflow: "FaStackOverflow",
  twitter: "FaTwitter",
  instagram: "FaInstagram",
}

const repoRoot = path.join(__dirname, "..")
const sourcePath = path.join(repoRoot, "node_modules/react-icons/fa/index.mjs")
const targetPath = path.join(repoRoot, "src/components/home/SocialIcons.astro")

const source = readFileSync(sourcePath, "utf8")

const icons = {}
for (const [id, fnName] of Object.entries(ICONS)) {
  const pattern = new RegExp(
    `export function ${fnName} \\(props\\) \\{\\s*\\n\\s*return GenIcon\\((.*)\\)\\(props\\);`
  )
  const match = source.match(pattern)
  if (!match) {
    throw new Error(`Could not extract ${fnName} from ${sourcePath}`)
  }
  const icon = JSON.parse(match[1])
  icons[id] = {
    viewBox: icon.attr.viewBox,
    d: icon.child.map((child) => child.attr.d).join(" "),
  }
}

const template = `---
// Social link icons for the v2 homepage.
// Path data extracted from react-icons/fa (Font Awesome 5 Free icons) by
// scripts/extract-social-icons.js, so the homepage does not depend on
// react-icons at runtime. Regenerate with: node scripts/extract-social-icons.js

const icons: Record<string, { viewBox: string; d: string }> = __ICONS__

interface Props {
  links: { id: string; link: string }[]
  className?: string
}

const { links, className = "" } = Astro.props
const knownLinks = links.filter(({ id }) => Boolean(icons[id]))
---

<div class:list={["home-socials", className]}>
  {
    knownLinks.map(({ id, link }) => (
      <a
        class="home-social-link"
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={id}
      >
        <svg
          aria-hidden="true"
          viewBox={icons[id].viewBox}
          width="1em"
          height="1em"
          fill="currentColor"
        >
          <path d={icons[id].d} />
        </svg>
      </a>
    ))
  }
</div>
`

const component = template.replace("__ICONS__", JSON.stringify(icons, null, 2))

writeFileSync(targetPath, component)
console.log(
  `Wrote ${Object.keys(icons).length} icons (${Object.keys(icons).join(", ")}) to ${path.relative(repoRoot, targetPath)}`
)
