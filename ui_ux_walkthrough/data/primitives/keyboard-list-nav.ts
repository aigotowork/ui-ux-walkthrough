/*
 * Primitive: keyboard-list-nav (v2)
 * Archetype: operational-workbench / catalog-gallery
 * Supports J/K and ArrowDown/ArrowUp queue navigation, '/' to focus search,
 * and Escape to dismiss inline confirmation bars without stealing input focus.
 */

export interface KeyboardNavOptions {
  getItems: () => string[];
  getActiveId: () => string | null;
  onSelect: (id: string) => void;
  searchInput?: HTMLInputElement | null;
  onEscape?: () => void;
}

export function bindKeyboardListNav(opts: KeyboardNavOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const el = event.target as HTMLElement | null;
    const inField = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    if (event.key === 'Escape') {
      if (inField) el.blur();
      opts.onEscape?.();
      return;
    }
    if (inField) return;
    if (event.key === '/' && opts.searchInput) {
      event.preventDefault();
      opts.searchInput.focus();
      opts.searchInput.select();
      return;
    }
    const k = event.key.toLowerCase();
    const dir = k === 'j' || event.key === 'ArrowDown' ? 1 : k === 'k' || event.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    const items = opts.getItems();
    if (!items.length) return;
    const idx = Math.max(0, items.indexOf(opts.getActiveId() || ''));
    event.preventDefault();
    opts.onSelect(items[(idx + dir + items.length) % items.length]);
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
