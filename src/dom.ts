// Small shared helper for building page elements.

// Builds an element and sets its text safely (text is never treated as HTML,
// so a name like "<b>hi</b>" can't break the page).
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
