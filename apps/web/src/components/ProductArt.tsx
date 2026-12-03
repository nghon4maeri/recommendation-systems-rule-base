// filepath: apps/web/src/components/ProductArt.tsx
// Product illustrations drawn in code. The dataset has no photos, so each product type gets
// its own silhouette (jumbo bag, lunch bag, cake stand, bunting...) filled with its real print.
import { useId } from 'react';
import type { Product } from '../types';
import { patternImage } from './Swatch';

type Kind =
  | 'jumbo'
  | 'lunch'
  | 'charlotte'
  | 'cases'
  | 'cakestand'
  | 'bunting'
  | 'heart'
  | 'clock'
  | 'teacup'
  | 'board'
  | 'bird'
  | 'tins'
  | 'gift';

export function kindOf(key: string): Kind {
  const has = (...w: string[]) => w.some((x) => key.includes(x));
  if (has('cake cases')) return 'cases';
  if (has('cakestand')) return 'cakestand';
  if (has('lunch bag', 'lunch box')) return 'lunch';
  if (has('charlotte')) return 'charlotte';
  if (has('jumbo', 'shopper', 'storage bag')) return 'jumbo';
  if (has('bunting', 'paper chain')) return 'bunting';
  if (has('t-light', 'heart of wicker', 'hanging heart')) return 'heart';
  if (has('clock')) return 'clock';
  if (has('teacup', 'mug', 'cup')) return 'teacup';
  if (has('chalkboard', 'sign', 'frame', 'block word')) return 'board';
  if (has('bird', 'ornament')) return 'bird';
  if (has('tins', 'baking set')) return 'tins';
  return 'gift';
}

const OUTLINE = '#3b342c';

interface ArtProps {
  product: Product;
  className?: string;
  /** Neutral stage behind the object; off for tiny thumbnails */
  stage?: boolean;
  /** Crop tight around the object, for small thumbnails */
  tight?: boolean;
}

export function ProductArt({ product, className = '', stage = true, tight = false }: ArtProps) {
  const id = useId().replace(/:/g, '');
  const pat = patternImage(product.swatch);
  const uri = pat?.image.slice(5, -2); // strip url("...")
  const fillId = `print-${id}`;
  const fill = `url(#${fillId})`;
  const kind = kindOf(product.key);
  const ink = product.swatch.ink;

  return (
    <svg viewBox={tight ? '36 8 128 132' : '0 0 200 150'} className={className} role="img" aria-label={product.name}>
      <defs>
        <pattern id={fillId} patternUnits="userSpaceOnUse" width={(pat?.size ?? 20) * 0.75} height={(pat?.size ?? 20) * 0.75}>
          <rect width="100%" height="100%" fill={product.swatch.ground} />
          {uri && <image href={uri} width={(pat?.size ?? 20) * 0.75} height={(pat?.size ?? 20) * 0.75} />}
        </pattern>
        <linearGradient id={`shade-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#1f1b16" stopOpacity="0.12" />
        </linearGradient>
      </defs>

      {stage && <rect x="-20" y="-20" width="240" height="190" fill="#efe9df" />}
      {/* soft contact shadow */}
      <ellipse cx="100" cy="134" rx="62" ry="7" fill="#1f1b16" opacity="0.1" />

      <g stroke={OUTLINE} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {kind === 'jumbo' && (
          <>
            <path d="M74 52 C74 18 126 18 126 52" fill="none" strokeWidth="5" stroke={ink} />
            <path d="M74 52 C74 18 126 18 126 52" fill="none" />
            <path d="M48 50 H152 L146 132 H54 Z" fill={fill} />
            <path d="M48 50 H152 L146 132 H54 Z" fill={`url(#shade-${id})`} stroke="none" />
            <path d="M48 50 H152" />
          </>
        )}
        {kind === 'lunch' && (
          <>
            <rect x="86" y="30" width="28" height="12" rx="6" fill="none" strokeWidth="4" stroke={ink} />
            <path d="M58 46 Q100 36 142 46 L142 130 H58 Z" fill={fill} />
            <path d="M58 46 Q100 36 142 46 L142 130 H58 Z" fill={`url(#shade-${id})`} stroke="none" />
            <path d="M62 50 Q100 42 138 50" strokeDasharray="3 3" fill="none" />
            <path d="M58 116 H142" opacity="0.5" />
          </>
        )}
        {kind === 'charlotte' && (
          <>
            <path d="M64 40 Q100 20 136 40" fill="none" strokeWidth="3" />
            <path d="M60 44 Q100 54 140 44 L132 132 H68 Z" fill={fill} />
            <path d="M60 44 Q100 54 140 44 L132 132 H68 Z" fill={`url(#shade-${id})`} stroke="none" />
            <path d="M64 52 Q100 62 136 52" fill="none" opacity="0.6" />
          </>
        )}
        {kind === 'cases' && (
          <>
            {[52, 84, 116].map((x, i) => (
              <g key={x} transform={`translate(${x - 52} ${i % 2 ? 6 : 0})`}>
                <path d="M34 78 H94 L84 128 H44 Z" fill={fill} />
                {[42, 52, 62, 72, 82].map((lx) => (
                  <path key={lx} d={`M${lx} 80 L${lx + (lx < 64 ? 3 : -3)} 126`} opacity="0.35" />
                ))}
                <ellipse cx="64" cy="78" rx="30" ry="6" fill="#fbf6ee" />
              </g>
            ))}
          </>
        )}
        {kind === 'cakestand' && (
          <>
            <path d="M100 18 V128" strokeWidth="3" stroke="#b9a37a" />
            <circle cx="100" cy="16" r="5" fill="#b9a37a" />
            {[
              [44, 50],
              [64, 86],
              [84, 122],
            ].map(([y, w]) => (
              <g key={y}>
                <ellipse cx="100" cy={y + 4} rx={w / 2} ry="7" fill={fill} />
                <ellipse cx="100" cy={y} rx={w / 2} ry="7" fill="#fdfbf7" />
              </g>
            ))}
            <path d="M84 132 H116" strokeWidth="3" stroke="#b9a37a" />
          </>
        )}
        {kind === 'bunting' && (
          <>
            <path d="M14 34 Q100 70 186 34" fill="none" stroke="#7b7266" />
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const x = 26 + i * 27;
              const y = 34 + Math.sin((i + 0.5) / 6 * Math.PI) * 30;
              return (
                <path
                  key={i}
                  d={`M${x} ${y} L${x + 22} ${y + 2} L${x + 10} ${y + 40} Z`}
                  fill={i % 2 ? fill : ink}
                />
              );
            })}
          </>
        )}
        {kind === 'heart' && (
          <>
            <path d="M100 10 V40" stroke="#b9a37a" strokeWidth="2" />
            <path
              d="M100 128 C40 92 46 46 76 44 C90 43 98 52 100 60 C102 52 110 43 124 44 C154 46 160 92 100 128 Z"
              fill={fill}
            />
            <ellipse cx="100" cy="88" rx="16" ry="6" fill="#fdfbf7" />
            <path d="M100 82 Q96 74 100 66 Q104 74 100 82 Z" fill="#f1b24a" stroke="none" />
          </>
        )}
        {kind === 'clock' && (
          <>
            <circle cx="72" cy="38" r="12" fill={ink} />
            <circle cx="128" cy="38" r="12" fill={ink} />
            <circle cx="100" cy="82" r="46" fill={ink} />
            <circle cx="100" cy="82" r="36" fill="#fdfbf7" />
            <path d="M100 82 V58 M100 82 L116 92" strokeWidth="2.4" />
            <path d="M70 126 L62 136 M130 126 L138 136" strokeWidth="3" />
          </>
        )}
        {kind === 'teacup' && (
          <>
            <ellipse cx="100" cy="122" rx="62" ry="12" fill={fill} />
            <path d="M58 60 H142 Q140 116 100 118 Q60 116 58 60 Z" fill={fill} />
            <path d="M142 70 Q166 72 158 92 Q152 104 136 102" fill="none" strokeWidth="5" stroke={ink} />
            <ellipse cx="100" cy="60" rx="42" ry="8" fill="#fdfbf7" />
          </>
        )}
        {kind === 'board' && (
          <>
            <path d="M100 18 L70 46 M100 18 L130 46" />
            <rect x="46" y="44" width="108" height="84" rx="6" fill="#3a3a38" />
            <rect x="54" y="52" width="92" height="68" rx="3" fill="none" stroke="#efe9df" opacity="0.4" />
            <path d="M86 82 C70 70 76 60 86 62 C92 63 96 68 100 74 C104 68 108 63 114 62 C124 60 130 70 114 82 L100 96 Z" fill="none" stroke="#efe9df" />
          </>
        )}
        {kind === 'bird' && (
          <>
            <path d="M100 12 V44" stroke="#b9a37a" strokeWidth="2" />
            <path d="M52 88 C52 58 84 44 112 52 C126 40 146 44 150 56 L134 60 C148 82 132 116 96 118 C70 120 52 108 52 88 Z" fill={fill} />
            <path d="M80 86 Q98 70 120 84 Q98 98 80 86 Z" fill={ink} opacity="0.7" />
            <circle cx="132" cy="54" r="2.4" fill={OUTLINE} />
          </>
        )}
        {kind === 'tins' && (
          <>
            {[
              [40, 58, 70],
              [70, 80, 60],
              [100, 100, 50],
            ].map(([x, y, w], i) => (
              <g key={i}>
                <rect x={x} y={y} width={w} height={128 - y} rx="4" fill={fill} />
                <rect x={x - 3} y={y - 6} width={w + 6} height="10" rx="3" fill={ink} />
              </g>
            ))}
          </>
        )}
        {kind === 'gift' && (
          <>
            <rect x="56" y="62" width="88" height="66" rx="3" fill={fill} />
            <rect x="50" y="48" width="100" height="18" rx="3" fill={fill} />
            <path d="M100 48 V128" strokeWidth="6" stroke={ink} />
            <path d="M100 48 C84 30 70 40 84 48 M100 48 C116 30 130 40 116 48" fill="none" strokeWidth="3" stroke={ink} />
          </>
        )}
      </g>
    </svg>
  );
}
