// Medaille der Spielhalle: Pixelbild mit ihrem Namen daneben (Spiel und Hauptquartier).

import { medalLabel } from '../../content/arcadeGames.ts';
import type { Medal } from '../../domain/arcade/levels.ts';
import { MEDAL_PICTURES } from '../pictures/badgePictures.ts';
import { Grid } from '../pixel/Pixel.tsx';

/** `small`: Bild 16 px (in einer Textzeile), sonst 48 px */
export function MedalTag({ medal, small }: { medal: Medal | null; small?: boolean }) {
  if (!medal) return <span className="medal none">noch keine Medaille</span>;
  return (
    <span className={`medal ${medal}`}>
      <Grid px={MEDAL_PICTURES[medal]} kind="gadget" size={small ? 16 : 48} />
      {medalLabel(medal)}
    </span>
  );
}
