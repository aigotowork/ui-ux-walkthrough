export function bindMotion(root: HTMLElement) {
  const html = document.documentElement;
  const progress = () => {
    const height = Math.max(1, html.scrollHeight - innerHeight);
    html.style.setProperty('--scroll-pct', `${Math.min(100, Math.max(0, scrollY / height * 100))}%`);
  };
  window.addEventListener('scroll', progress, { passive: true });
  new ResizeObserver(progress).observe(root);
  progress();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!reduced.matches) entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
    root.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  }

  const fine = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const hero = root.querySelector<HTMLElement>('[data-tilt-target]');
  const clear = () => {
    hero?.style.removeProperty('--rx');
    hero?.style.removeProperty('--ry');
    html.style.removeProperty('--cursor-on');
    root.querySelectorAll<HTMLElement>('.magnetic > span').forEach(span => span.style.removeProperty('transform'));
  };
  fine.addEventListener('change', clear);
  html.addEventListener('pointerleave', clear);
  window.addEventListener('blur', clear);
  window.addEventListener('pointermove', event => {
    if (!fine.matches || event.pointerType === 'touch') return;
    html.style.setProperty('--mx', `${event.clientX}px`);
    html.style.setProperty('--my', `${event.clientY}px`);
    html.style.setProperty('--cursor-on', '1');
  }, { passive: true });
  root.querySelectorAll<HTMLElement>('.magnetic, [data-tilt-stage]').forEach(el => {
    const label = el.querySelector<HTMLElement>(':scope > span');
    el.addEventListener('pointermove', event => {
      if (!fine.matches || event.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width - 0.5;
      const y = (event.clientY - r.top) / r.height - 0.5;
      if (label) label.style.transform = `translate(${x * 6}px, ${y * 4}px)`;
      else if (hero) {
        hero.style.setProperty('--rx', `${-y * 2.5}deg`);
        hero.style.setProperty('--ry', `${x * 3.5}deg`);
      }
    });
    el.addEventListener('pointerleave', () => {
      if (label) label.style.removeProperty('transform');
      else if (hero) {
        hero.style.removeProperty('--rx');
        hero.style.removeProperty('--ry');
      }
    });
  });
}
