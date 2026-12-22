import { COPY } from '../content/i18n.ts';
import type { Locale } from '../content/types.ts';

type TransferState = 'empty' | 'copy' | 'pending' | 'confirmed' | 'select' | 'selected' | 'manual';
const transfers = new WeakMap<HTMLButtonElement, TextTransfer>();

class TextTransfer {
  private state: TransferState;
  private readonly box: HTMLElement;

  constructor(private readonly button: HTMLButtonElement, readonly locale: Locale, readonly text: string) {
    this.box = button.closest<HTMLElement>('.term-box, .yaml-sheet, .cli-row')!;
    const canWrite = window.isSecureContext && typeof navigator.clipboard?.writeText === 'function';
    this.state = !text ? 'empty' : canWrite ? 'copy' : 'select';
    this.render(this.state);
  }

  private render(state: TransferState) {
    this.state = state;
    const { button, locale } = this;
    const t = COPY[locale];
    const zh = locale === 'zh';
    button.hidden = state === 'empty';
    button.dataset.state = state === 'copy' || state === 'select' || state === 'empty' ? 'idle' : state;
    button.setAttribute('aria-disabled', String(state === 'empty' || state === 'pending' || state === 'confirmed'));
    button.setAttribute('aria-busy', String(state === 'pending'));
    button.classList.toggle('copied', state === 'confirmed');
    button.textContent = state === 'confirmed' ? `${t.copied_btn} ✓`
      : state === 'pending' ? (zh ? '复制中…' : 'Copying…')
      : state === 'selected' ? (zh ? '已选中 · ⌘/Ctrl+C' : 'Selected · ⌘/Ctrl+C')
      : state === 'copy' ? t.copy_btn : (zh ? '选中全文' : 'Select all');
    this.box.querySelector<HTMLElement>('.copy-status')!.textContent =
      state === 'confirmed' ? t.copied_btn
      : state === 'selected' ? (zh ? '已选中全文，请手动复制。' : 'Full text selected. Copy it manually.')
      : state === 'manual' ? (zh ? '请选中下方全文并手动复制。' : 'Select the full text below and copy it manually.') : '';
  }

  private get current() {
    return this.button.isConnected && transfers.get(this.button) === this && this.button.dataset.copy === this.text;
  }

  refreshSelection() {
    if (this.state !== 'selected') return;
    const selection = window.getSelection();
    const code = this.box.querySelector('pre code, code');
    if (!selection || !code?.contains(selection.anchorNode) || !code.contains(selection.focusNode) ||
        selection.toString() !== this.text || this.box.hidden) this.render('select');
  }

  private select(canSelect: boolean) {
    const code = this.box.querySelector('pre code, code')!;
    code.textContent = this.text;
    let selected = false;
    if (canSelect && !this.button.closest('[hidden], .term-box:not(.active)')) {
      try {
        const selection = window.getSelection();
        selection?.selectAllChildren(code);
        selected = selection?.anchorNode === code && selection.toString() === this.text;
      } catch {
        // Some browsers expose Selection but disallow programmatic selection.
        selected = false;
      }
    }
    this.render(selected ? 'selected' : 'manual');
  }

  async activate() {
    if (this.state === 'empty' || this.state === 'pending' || this.state === 'confirmed') return;
    if (this.state !== 'copy') return this.select(true);

    const focus = document.activeElement;
    this.render('pending');
    try {
      await navigator.clipboard.writeText(this.text);
    } catch {
      if (this.current) this.select(document.activeElement === focus);
      return;
    }
    if (!this.current) return;
    this.render('confirmed');
    window.setTimeout(() => {
      if (this.current) this.render('copy');
    }, 1800);
  }
}

function transferFor(button: HTMLButtonElement, locale: Locale) {
  const text = button.dataset.copy ?? '';
  const existing = transfers.get(button);
  if (existing && existing.text === text && existing.locale === locale) return existing;
  const transfer = new TextTransfer(button, locale, text);
  transfers.set(button, transfer);
  return transfer;
}

export function prepareCopies(root: HTMLElement, locale: Locale) {
  document.addEventListener('selectionchange', refreshSelections);
  for (const button of root.querySelectorAll<HTMLButtonElement>('button[data-action="copy-text"]')) {
    transferFor(button, locale);
  }
}

function refreshSelections() {
  for (const button of document.querySelectorAll<HTMLButtonElement>('.copy-btn[data-state="selected"]')) {
    transfers.get(button)?.refreshSelection();
  }
}

export function copyText(button: HTMLButtonElement, locale: Locale) {
  return transferFor(button, locale).activate();
}
