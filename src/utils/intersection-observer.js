import IntersectionObserverImport from "@researchgate/react-intersection-observer"

// This package only declares a CommonJS entry point in its `main` field. When
// the SSR build leaves it external, Node's ESM interop exposes the whole
// `exports` object as the default export, so `<IntersectionObserver>` receives
// an object instead of a component. Unwrap it when needed.
const IntersectionObserver =
  IntersectionObserverImport?.default ?? IntersectionObserverImport

export default IntersectionObserver
