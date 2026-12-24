// Motion for switching pages: the sidebar highlight glides to the open page's item while the
// new page's title, cards and tables arrive one after another. Used by AppShell.

// Puts the highlight behind the active item. Without `glide` it jumps there.
export function moveHighlight(nav, glide) {
  const highlight = nav.querySelector('.nav-highlight');
  const item = nav.querySelector('.nav-item.active');
  const top = item?.offsetTop ?? 0;
  const height = item?.offsetHeight ?? 0;
  highlight.style.transitionDuration = glide ? '' : '0s';
  highlight.style.transform = `translateY(${top}px)`;
  highlight.style.height = `${height}px`;
}

const CARD = '.card, .stat-card';
const HEADING = '.eyebrow, .page-title, .page-subtitle'; // arrive together, as one block

// A container of cards hands them over one by one; anything else moves as a single block.
function blocksOf(el) {
  const children = [...el.children];
  return !el.matches(CARD) && children.some((c) => c.matches(CARD)) ? children.flatMap((c) => blocksOf(c)) : [el];
}

// Only opacity and transform change, so everything is clickable from the first moment.
export function cascadeIn(content) {
  if (!content) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const blocks = [...content.children]
    .flatMap((el) => blocksOf(el))
    .map((el) => ({ el, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.top < window.innerHeight) // the rest is off screen
    .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left); // reading order

  let delay = 0;
  let gap = 45; // ms, shrinking with each block so fuller pages don't take noticeably longer
  blocks.forEach(({ el }, i) => {
    if (i > 0 && !el.matches(HEADING)) {
      delay += gap;
      gap *= 0.85;
    }
    el.animate(
      [
        { opacity: 0, transform: calm ? 'none' : 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: calm ? 160 : 340,
        delay: calm ? 0 : delay,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'backwards',
      }
    );
  });
}
