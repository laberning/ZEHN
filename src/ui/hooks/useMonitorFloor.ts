// Maße des Monitors in der Tippphase: Boden und Höchsthöhe. Der Text behält drei Zeilen (ein Hinweis nimmt eine), das Tastaturbild füllt den Rest.

import { useLayoutEffect, useRef } from 'react';

const px = (value: string) => Number.parseFloat(value) || 0;

/** So viele Zeilen Text behält der Monitor mindestens, auch mit einem Hinweis */
const MIN_LINES = 2;

export interface MonitorSizes {
  /**
   * Boden: Rahmen, Kopf und Hinweiszeile, dazu der Text mit zwei Zeilen und einer Reserve: eine dritte Zeile oder ein einzeiliger Hinweis, was höher
   * ist (kürzere Texte nur mit ihrer Höhe). Ein Hinweis (`role="alert"`) nimmt seinen Platz aus der Reserve; erst ein höherer hebt den Boden
   */
  floor: number;
  /** Höchsthöhe: alles, der Text ganz */
  full: number;
}

/**
 * Die Höhen des Monitors aus den gemessenen Teilen. Die Höhe der Hinweise hängt von ihrem Umbruch ab und die Höhe des Textes von seiner Länge;
 * CSS kennt als Höhe des Inhalts nur die des ganzen Textes und kann „drei Zeilen, kürzere Texte ganz, ein Hinweis nimmt eine davon“ nicht vorab
 * rechnen, darum misst man. Wie hoch ein einzeiliger Hinweis ist, zeigt ein unsichtbares Maß im Monitor (`.warn-probe`, ohne Platz im Layout): Auf
 * kleinen Fenstern ist er höher als eine Zeile Text (1024×560: 37 px gegen 28,6 px), die Reserve ist dann so hoch wie er.
 */
export function monitorSizes(monitor: HTMLElement): MonitorSizes {
  const style = getComputedStyle(monitor);
  const gap = px(style.rowGap);
  const outer = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return el.getBoundingClientRect().height + px(s.marginTop) + px(s.marginBottom);
  };
  const children = [...monitor.children] as HTMLElement[];
  const probe = children.find((el) => el.classList.contains('warn-probe'));
  const items = children.filter((el) => el !== probe);
  const textBox = items.find((el) => el.classList.contains('text'));
  let chrome = px(style.paddingTop) + px(style.paddingBottom) + px(style.borderTopWidth) + px(style.borderBottomWidth); // ohne Text und Hinweise
  let alerts = 0; // Hinweise samt ihrem Abstand
  items.forEach((el, i) => {
    const h = outer(el) + (i > 0 ? gap : 0);
    if (el.getAttribute('role') === 'alert') alerts += h;
    else if (el !== textBox) chrome += h;
    else if (i > 0) chrome += gap;
  });
  if (!textBox) return { floor: chrome + alerts, full: chrome + alerts };
  const t = getComputedStyle(textBox);
  const scroll = textBox.querySelector<HTMLElement>('.text-scroll');
  const line = scroll ? px(getComputedStyle(scroll).lineHeight) : 0;
  const around = px(t.paddingTop) + px(t.paddingBottom) + px(t.borderTopWidth) + px(t.borderBottomWidth);
  const own = Math.max(px(t.minHeight), (scroll?.scrollHeight ?? 0) + around); // der ganze Text (nie unter der Mindesthöhe des Feldes)
  const two = Math.max(px(t.minHeight), Math.min(own, MIN_LINES * line + around));
  const reserve = Math.max(line, probe ? outer(probe) + gap : 0);
  const text = Math.max(Math.min(own, two + reserve), two + alerts);
  return { floor: chrome + text, full: chrome + alerts + own };
}

/**
 * Setzt Boden und Höchsthöhe des Monitors (`monitorSizes`): Er schrumpft nie unter den Boden (zwei Zeilen Text und die Reserve samt Kopf, Hinweisen
 * und Hinweiszeile); fehlt Höhe, gibt nur das Tastaturbild nach, bis zu seiner Mindestgröße, dann rollt die Seite. Ist Platz übrig, wächst der
 * Monitor bis zum ganzen Text, das Bild bleibt an der Höchstgröße. Ein einzeiliger Hinweis ändert den Boden nicht (er füllt die Reserve): Das Bild
 * springt nicht, wenn er kommt oder geht. Misst nach jedem Zeichnen (ein Hinweis kommt oder geht, der Text wechselt) und wenn sich seine Größe
 * ändert (Breite, Drehung, nachgeladene Schrift). Die Werte hängen nur an den Teilen, nicht an der Höhe des Monitors selbst: Das Setzen löst keine
 * neue Messung mit anderem Ergebnis aus.
 */
export function useMonitorFloor() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) applySizes(ref.current);
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Im nächsten Bild setzen, nicht im Rückruf selbst: Der Monitor ist das beobachtete Element, eine neue Höhe im Rückruf meldete der Browser
    // als „ResizeObserver loop completed with undelivered notifications“
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => applySizes(el));
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return ref;
}

function applySizes(el: HTMLElement) {
  const { floor, full } = monitorSizes(el);
  const flex = `1 0 ${floor}px`;
  // nur schreiben, was sich ändert (sonst rechnet der Browser das Layout umsonst neu)
  if (el.style.flex !== flex) el.style.flex = flex;
  if (el.style.minHeight !== `${floor}px`) el.style.minHeight = `${floor}px`;
  if (el.style.maxHeight !== `${full}px`) el.style.maxHeight = `${full}px`;
}
