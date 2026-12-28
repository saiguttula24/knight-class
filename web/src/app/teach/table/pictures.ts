import { signal } from '@angular/core';
import type { Color } from '../../../../../api/src/contract';
import type { PieceLetter } from '../../pieces/shapes';
import type { View } from '../contract';

interface Kind {
  color: Color;
  letter: PieceLetter;
}

const at = (name: string) => `teach/table/${name}`;
const codeOf = ({ color, letter }: Kind) => color[0] + letter;

export const GROUNDS: Record<View, string> = { '3d': at('board.webp'), '2d': at('top-dawn.jpg') };
export const flatPicture = (kind: Kind) => at(`icon-${codeOf(kind)}.webp`);
/** Both colors have the same shapes, but the knights look in different directions. */
export const shadowPicture = (kind: Kind) =>
  at(`shadow-${kind.letter === 'n' ? codeOf(kind) : kind.letter}.webp`);
const solidPictures = (kind: Kind) => at(`${codeOf(kind)}-`);
/** In 3D a piece looks a little different on every square. */
export const solidPicture = (kind: Kind, square: string) => `${solidPictures(kind)}${square}.webp`;

/** Loads pictures ahead of time, so that they appear without a flicker. */
export class Pictures {
  /** As long as somebody holds an image, the browser keeps it in memory. */
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly loaded = signal<ReadonlySet<string>>(new Set());
  private readonly failed = signal<ReadonlySet<string>>(new Set());

  has(url: string): boolean {
    return this.loaded().has(url);
  }

  /** Nobody has to wait for this picture any longer: it is there, or it does not come. */
  isSettled(url: string): boolean {
    return this.has(url) || this.failed().has(url);
  }

  /** The picture of a piece on its square. Until it is there: the one that is shown, or any other of the same piece. */
  solid(kind: Kind, square: string, shown?: string): string | undefined {
    const right = solidPicture(kind, square);
    if (this.has(right)) return right;
    const isSameKind = (url: string) => url.startsWith(solidPictures(kind));
    return shown && isSameKind(shown) ? shown : [...this.loaded()].find(isSameKind);
  }

  /** A picture that failed is asked for again as soon as somebody needs it again. */
  load(urls: string[], priority: 'high' | 'low'): void {
    for (const url of urls) {
      if (this.images.has(url)) continue;
      const image = new Image();
      image.fetchPriority = priority;
      image.src = url;
      this.images.set(url, image);
      image.decode().then(
        () => this.loaded.update((loaded) => new Set(loaded).add(url)),
        () => {
          this.images.delete(url);
          this.failed.update((failed) => new Set(failed).add(url));
        },
      );
    }
  }
}
