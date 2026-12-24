// Runs inside the page: shots.mjs sends this function's source, so it can't use anything outside it.
export function auditPage() {
  const targets = [
    ...document.querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]",
    ),
  ];
  const measure = (element) => {
    const tapped = element.matches("input[type=checkbox], input[type=radio]")
      ? (element.closest("label") ?? element.labels?.[0] ?? element)
      : element;
    const { width, height } = tapped.getBoundingClientRect();
    const name =
      tapped.textContent.trim().replace(/\s+/g, " ").slice(0, 40) ||
      element.getAttribute("aria-label") ||
      element.getAttribute("name") ||
      element.tagName.toLowerCase();
    const min = Number(element.dataset.compactTarget ?? 44);
    const shown = element.checkVisibility() && width > 1 && height > 1;
    return { name, height: Math.round(height), small: shown && height < min };
  };
  return {
    width: document.documentElement.scrollWidth,
    small: targets
      .map(measure)
      .filter(({ small }) => small)
      .map(({ name, height }) => `"${name}" ${height}px`),
  };
}
