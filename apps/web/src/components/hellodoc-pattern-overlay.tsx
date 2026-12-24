import { useId } from 'react';
import { cn } from '@/lib/utils';

interface HelloDocPatternOverlayProps {
  className?: string;
}

type WaveConfig = {
  id: string;
  crest: (offsetY: number) => string;
  silhouette: string;
  lineCount: number;
  spacing: number;
};

const WAVES: WaveConfig[] = [
  // 1. Uppermost background swell (starts above top edge so zero top gap)
  {
    id: 'w1',
    crest: (dy) =>
      `M 120,${-28 + dy} C 200,${-2 + dy} 255,${-40 + dy} 340,${-12 + dy} C 430,${16 + dy} 510,${10 + dy} 620,${-26 + dy}`,
    silhouette:
      'M 120,-28 C 200,-2 255,-40 340,-12 C 430,16 510,10 620,-26 L 620,380 L 120,380 Z',
    lineCount: 22,
    spacing: 5.5,
  },
  // 2. Upper sweeping crest
  {
    id: 'w2',
    crest: (dy) =>
      `M 140,${52 + dy} C 215,${18 + dy} 275,${78 + dy} 375,${52 + dy} C 470,${26 + dy} 540,${-6 + dy} 620,${18 + dy}`,
    silhouette:
      'M 140,52 C 215,18 275,78 375,52 C 470,26 540,-6 620,18 L 620,380 L 140,380 Z',
    lineCount: 22,
    spacing: 5.5,
  },
  // 3. Mid-right smooth rolling wave crest (no self-crossing fold)
  {
    id: 'w3',
    crest: (dy) =>
      `M 180,${124 + dy} C 265,${162 + dy} 345,${108 + dy} 430,${78 + dy} C 490,${58 + dy} 550,${104 + dy} 620,${86 + dy}`,
    silhouette:
      'M 180,124 C 265,162 345,108 430,78 C 490,58 550,104 620,86 L 620,380 L 180,380 Z',
    lineCount: 22,
    spacing: 5.5,
  },
  // 4. Center rolling swell
  {
    id: 'w4',
    crest: (dy) =>
      `M 160,${178 + dy} C 245,${148 + dy} 310,${210 + dy} 405,${166 + dy} C 480,${132 + dy} 550,${142 + dy} 620,${158 + dy}`,
    silhouette:
      'M 160,178 C 245,148 310,210 405,166 C 480,132 550,142 620,158 L 620,380 L 160,380 Z',
    lineCount: 22,
    spacing: 5.5,
  },
  // 5. Lower-right sweeping swell (smoothly fills bottom-right)
  {
    id: 'w5',
    crest: (dy) =>
      `M 205,${234 + dy} C 295,${228 + dy} 380,${178 + dy} 470,${186 + dy} C 535,${192 + dy} 575,${226 + dy} 620,${214 + dy}`,
    silhouette:
      'M 205,234 C 295,228 380,178 470,186 C 535,192 575,226 620,214 L 620,380 L 205,380 Z',
    lineCount: 24,
    spacing: 5.5,
  },
  // 6. Foreground sweeping base swell
  {
    id: 'w6',
    crest: (dy) =>
      `M 150,${280 + dy} C 245,${240 + dy} 315,${260 + dy} 395,${288 + dy} C 475,${316 + dy} 550,${278 + dy} 620,${266 + dy}`,
    silhouette:
      'M 150,280 C 245,240 315,260 395,288 C 475,316 550,278 620,266 L 620,380 L 150,380 Z',
    lineCount: 24,
    spacing: 5.5,
  },
];

/**
 * Theme-aware pure inline SVG layered fine-line ocean swell pattern.
 * Front waves mask out lines behind them transparently so the frosted glass remains intact.
 */
export function HelloDocPatternOverlay({ className }: HelloDocPatternOverlayProps) {
  const uid = useId();

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden text-[var(--doctor-accent,#2563EB)]',
        className,
      )}
      style={{
        maskImage:
          'linear-gradient(to left, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.20) 36%, transparent 68%)',
        WebkitMaskImage:
          'linear-gradient(to left, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.20) 36%, transparent 68%)',
      }}
    >
      <svg
        className="size-full"
        viewBox="0 0 580 310"
        preserveAspectRatio="xMaxYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {WAVES.map((wave, idx) => {
            const frontWaves = WAVES.slice(idx + 1);
            if (frontWaves.length === 0) return null;
            return (
              <mask key={wave.id} id={`${uid}-${wave.id}`}>
                <rect x="0" y="-60" width="640" height="440" fill="white" />
                {frontWaves.map((fw) => (
                  <path key={fw.id} d={fw.silhouette} fill="black" />
                ))}
              </mask>
            );
          })}
        </defs>

        {WAVES.map((wave, idx) => {
          const hasMask = idx < WAVES.length - 1;
          return (
            <g
              key={wave.id}
              mask={hasMask ? `url(#${uid}-${wave.id})` : undefined}
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
            >
              {Array.from({ length: wave.lineCount }, (_, lineIdx) => (
                <path key={lineIdx} d={wave.crest(lineIdx * wave.spacing)} />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
