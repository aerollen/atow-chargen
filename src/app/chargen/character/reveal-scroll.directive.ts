import { Directive, DestroyRef, ElementRef, inject } from '@angular/core';

const revealSection = '[data-reveal-section]';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

/** Prioritize the reveal, following siblings, its source, then the previous scroll position. */
@Directive({ selector: '[appRevealScroll]', standalone: true })
export class RevealScrollDirective {
  constructor() {
    const river = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const view = river.ownerDocument.defaultView;
    const destroyRef = inject(DestroyRef);
    if (!view) return;

    const visibleSections = () => Array.from(
      river.querySelectorAll<HTMLElement>(revealSection)
    ).filter(section => section.getClientRects().length > 0);

    let frame: number | undefined;
    const onAction = (event: Event) => {
      if (frame !== undefined || !event.isTrusted) return;
      const control = (event.target as HTMLElement).closest<HTMLElement>('button, input, select, textarea, label');
      if (!control) return;

      const before = new Set(visibleSections());
      const previousScroll = view.scrollY;
      const source = control.closest<HTMLElement>('[data-reveal-source], .background-selection-row')
        ?? control.closest<HTMLElement>(`${revealSection}, form, section, app-stage0, app-module-stage, app-stage3`)
        ?? control;
      const sourceBefore = source.getBoundingClientRect();
      const controlBefore = control.getBoundingClientRect();
      const heading = control.closest('[data-reveal-context], app-random-life-event')
        ?.querySelector(':scope > h3');
      const following: Element[] = [];
      for (let sibling = source.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
        if (sibling.getClientRects().length > 0) following.push(sibling);
      }
      const scrollToReveal = () => {
        frame = undefined;
        const revealed = visibleSections().filter(section => !before.has(section));
        if (revealed.length === 0) return;

        const bounds = revealed.map(section => section.getBoundingClientRect());
        const top = Math.min(...bounds.map(section => section.top));
        const bottom = Math.max(...bounds.map(section => section.bottom));
        const padding = 12;
        const viewportBottom = river.ownerDocument.documentElement.clientHeight - padding;
        const maximum = top - padding;
        // If the reveal is too tall, fill the viewport from its beginning.
        const minimum = Math.min(bottom - viewportBottom, maximum);
        let preferredMinimum = minimum;
        let preferredMaximum = maximum;

        // Keep the active section's heading when it fits alongside the full reveal.
        if (heading?.getClientRects().length) {
          const rect = heading.getBoundingClientRect();
          const withHeadingMinimum = Math.max(minimum, rect.bottom - viewportBottom);
          const withHeadingMaximum = Math.min(maximum, rect.top - padding);
          if (withHeadingMinimum <= withHeadingMaximum) {
            preferredMinimum = withHeadingMinimum;
            preferredMaximum = withHeadingMaximum;
          }
        }

        // Narrow the valid scroll range to show as much of the following content as possible.
        const below = following
          .filter(sibling => sibling.parentElement === source.parentElement && sibling.getClientRects().length > 0)
          .map(sibling => sibling.getBoundingClientRect())
          .filter(sibling => sibling.top >= source.getBoundingClientRect().bottom - 1 && sibling.height > 0);
        const prefer = (top: number, bottom: number) => {
          const start = top - padding;
          const end = bottom - viewportBottom;
          const nextMinimum = clamp(Math.min(start, end), preferredMinimum, preferredMaximum);
          preferredMaximum = clamp(Math.max(start, end), preferredMinimum, preferredMaximum);
          preferredMinimum = nextMinimum;
        };
        if (below.length > 0) {
          prefer(Math.min(...below.map(sibling => sibling.top)), Math.max(...below.map(sibling => sibling.bottom)));
        }

        if (control.isConnected && control.getClientRects().length > 0) {
          // Use the old section's size, not its expanded size, so the reveal isn't counted twice.
          const shift = control.getBoundingClientRect().top - controlBefore.top;
          prefer(sourceBefore.top + shift, sourceBefore.bottom + shift);
        }

        const offset = clamp(previousScroll - view.scrollY, preferredMinimum, preferredMaximum);
        if (offset !== 0) view.scrollBy({ top: offset, behavior: 'instant' });
      };
      // Give Angular a frame to render changes scheduled by the event.
      frame = view.requestAnimationFrame(() => {
        frame = view.requestAnimationFrame(scrollToReveal);
      });
    };

    // Capture the old layout before Angular's click or value-change handler runs.
    for (const type of ['click', 'input', 'change']) river.addEventListener(type, onAction, true);
    destroyRef.onDestroy(() => {
      for (const type of ['click', 'input', 'change']) river.removeEventListener(type, onAction, true);
      if (frame !== undefined) view.cancelAnimationFrame(frame);
    });
  }
}
