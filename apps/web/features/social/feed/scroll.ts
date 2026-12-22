// Each home list scrolls inside its own pull-to-refresh container, so
// viewport-relative observers would ignore their margins. These helpers find
// the element that actually scrolls a list without depending on the class
// names of the component that provides it.

function scrolls(element: Element) {
  const overflow = getComputedStyle(element).overflowY;
  return overflow === "auto" || overflow === "scroll";
}

/** Nearest scrolling ancestor, or null when the document scrolls. */
export function scrollRoot(element: Element | null): Element | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement)
      return null;
    if (scrolls(node)) return node;
  }
  return null;
}

/** First scrolling descendant of a panel, or the document scroller. */
export function findScroller(panel: Element | null): Element | null {
  if (!panel) return null;
  const queue: Element[] = [panel];
  for (let depth = 0; depth < 5 && queue.length; depth += 1) {
    const level = queue.splice(0);
    for (const node of level) {
      if (scrolls(node)) return node;
      queue.push(...Array.from(node.children));
    }
  }
  return document.scrollingElement;
}
