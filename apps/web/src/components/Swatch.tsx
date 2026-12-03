// filepath: apps/web/src/components/Swatch.tsx
// A product's print drawn in code: the dataset is mostly patterned bags, lunch bags and
// party goods, so a fabric swatch says more than a stock photo of the wrong thing.
import type { CSSProperties } from 'react';
import type { Swatch as SwatchSpec } from '../types';

const svg = (body: string, size: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>${body}</svg>`,
  )}")`;

export function patternImage({ pattern, ink }: SwatchSpec): { image: string; size: number } | null {
  switch (pattern) {
    case 'dots':
      return { size: 24, image: svg(`<circle cx='6' cy='6' r='3.4' fill='${ink}'/><circle cx='18' cy='18' r='3.4' fill='${ink}'/>`, 24) };
    case 'crosses':
      return {
        size: 28,
        image: svg(
          `<g fill='${ink}' opacity='.9'><circle cx='7' cy='6.5' r='3.2'/><rect x='5.4' y='9' width='3.2' height='2.4' rx='.6'/></g>` +
            `<g fill='${ink}' opacity='.9'><circle cx='21' cy='20.5' r='3.2'/><rect x='19.4' y='23' width='3.2' height='2.4' rx='.6'/></g>`,
          28,
        ),
      };
    case 'stars':
      return {
        size: 30,
        image: svg(
          `<path d='M7 3l1.2 2.8 3 .3-2.3 2 .7 3L7 9.6 4.4 11.1l.7-3-2.3-2 3-.3z' fill='${ink}'/>` +
            `<circle cx='22' cy='20' r='1.4' fill='${ink}'/><circle cx='15' cy='26' r='.9' fill='${ink}'/>`,
          30,
        ),
      };
    case 'checks':
      return { size: 20, image: svg(`<rect width='10' height='10' fill='${ink}' opacity='.28'/><rect x='10' y='10' width='10' height='10' fill='${ink}' opacity='.28'/>`, 20) };
    case 'flowers':
      return {
        size: 32,
        image: svg(
          `<g fill='${ink}'><circle cx='8' cy='5' r='2.4'/><circle cx='11' cy='8' r='2.4'/><circle cx='8' cy='11' r='2.4'/><circle cx='5' cy='8' r='2.4'/></g>` +
            `<circle cx='8' cy='8' r='1.6' fill='#f1d48a'/><circle cx='24' cy='24' r='2.2' fill='${ink}' opacity='.6'/>`,
          32,
        ),
      };
    case 'leaves':
      return { size: 28, image: svg(`<path d='M6 18c0-7 5-12 12-12 0 7-5 12-12 12z' fill='${ink}' opacity='.75'/><path d='M6 18l8-8' stroke='#eef0e4' stroke-width='1'/>`, 28) };
    case 'stripes':
      return { size: 16, image: svg(`<rect width='8' height='16' fill='${ink}' opacity='.35'/>`, 16) };
    case 'bunting':
      return {
        size: 36,
        image: svg(
          `<path d='M0 4h36' stroke='#7b7266' stroke-width='1'/><path d='M2 4h10l-5 10z' fill='${ink}'/><path d='M20 4h10l-5 10z' fill='${ink}' opacity='.55'/>` +
            `<path d='M0 22h36' stroke='#7b7266' stroke-width='1'/><path d='M11 22h10l-5 10z' fill='${ink}' opacity='.8'/>`,
          36,
        ),
      };
    case 'hearts':
      return { size: 26, image: svg(`<path d='M7 11.5S2 8.4 2 5.3A2.6 2.6 0 0 1 7 4a2.6 2.6 0 0 1 5 1.3C12 8.4 7 11.5 7 11.5z' fill='${ink}'/>`, 26) };
    default:
      return null;
  }
}

interface SwatchProps {
  swatch: SwatchSpec;
  className?: string;
  /** Larger prints on big tiles, denser on small thumbnails */
  scale?: number;
}

export function Swatch({ swatch, className = '', scale = 1 }: SwatchProps) {
  const p = patternImage(swatch);
  const style: CSSProperties = {
    backgroundColor: swatch.ground,
    backgroundImage: p?.image,
    backgroundSize: p ? `${p.size * scale}px ${p.size * scale}px` : undefined,
  };
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden ${className}`}
      style={style}
    >
      {/* soft fold of fabric: a neutral tone shift, not a hue gradient */}
      <div className="absolute inset-0 bg-[linear-gradient(160deg,rgb(255_255_255/0.18),transparent_45%,rgb(31_27_22/0.06))]" />
    </div>
  );
}
