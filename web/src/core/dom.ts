export const elementOf = (t: EventTarget | null | undefined): Element | null => (t instanceof Element ? t : null)
export const htmlOf = (t: EventTarget | null | undefined): HTMLElement | null => (t instanceof HTMLElement ? t : null)
export const nodeOf = (t: EventTarget | null | undefined): Node | null => (t instanceof Node ? t : null)
export const focusableOf = (t: EventTarget | null | undefined): HTMLElement | SVGElement | null => (t instanceof HTMLElement || t instanceof SVGElement ? t : null)
export const closestOf = <E extends Element = Element>(t: EventTarget | null | undefined, selector: string): E | null => (t instanceof Element ? t.closest<E>(selector) : null)

/** A gesture may end without its pointer's end when the page is hidden, loses focus or goes away. */
export function onAway(stop: () => void) {
  const hidden = () => { if (document.hidden) stop() }
  document.addEventListener("visibilitychange", hidden)
  addEventListener("blur", stop)
  addEventListener("pagehide", stop)
  return () => {
    document.removeEventListener("visibilitychange", hidden)
    removeEventListener("blur", stop)
    removeEventListener("pagehide", stop)
  }
}
