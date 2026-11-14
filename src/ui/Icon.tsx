import { memo } from 'react';
import { asset } from './util';

/**
 * Glyphs are white shapes on transparency, used as masks so CSS can colour them. Dozens are on screen
 * at once and the screen redraws every game day, so an icon whose name and size did not change is skipped.
 */
export const Icon = memo(function Icon({ name, size, className }: { name: string; size?: number | string; className?: string }) {
  const url = `url("${asset(`icons/${name}.webp`)}")`;
  return <span className={`icon ${className ?? ''}`} aria-hidden style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url }} />;
});

/** A specimen on a transparent background. */
export function Cutout({ kimchi, className }: { kimchi: string; className?: string }) {
  return <img className={`cutout ${className ?? ''}`} src={asset(`images/cutouts/${kimchi}.webp`)} alt="" draggable={false} />;
}
