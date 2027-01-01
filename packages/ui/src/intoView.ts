/**
 * Rollt ein neu erschienenes Element ins Bild (als `ref`), etwa den „Weiter“-Knopf einer Quizfrage,
 * der im Querformat am Handy sonst unter dem Bildrand liegt.
 */
export function intoViewOnMount(element: HTMLElement | null): void {
  element?.scrollIntoView?.({ block: 'nearest' });
}
