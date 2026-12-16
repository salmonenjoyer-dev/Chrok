import { useEffect, useState } from 'react';
import { BLOCK_PATHS } from '../ambientBlocks';
import { useAuthCopy } from '../copy';

const ROAD_PATHS = [
  'M-20,385 Q250,322 520,282 T1000,200',
  'M-20,700 Q300,660 620,595 T1000,520',
  'M440,-20 C420,200 480,420 470,800',
  'M-20,165 C250,190 500,180 1000,95',
  'M110,800 L720,20',
  'M250,-20 C230,250 285,460 262,800',
  'M-20,540 C200,520 420,560 640,520',
  'M560,-20 C540,180 600,380 590,800',
  'M-560,420 C-400,410 -150,400 -20,385',
  'M-560,740 C-350,730 -150,715 -20,700',
  'M-560,190 C-350,180 -150,170 -20,165',
  'M-560,560 C-350,555 -150,545 -20,540',
  'M-300,-20 C-320,250 -270,500 -290,800',
  'M-560,40 L-60,800',
];

const ROUTE = 'M375,196 C390,250 405,290 400,330 C395,370 368,385 358,412 C350,440 385,470 432,487 C470,500 520,505 598,495';

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Crop matching the prototype: zoomed phone strip, 1:1 tablet and laptop views. */
function layoutFor(width: number, height: number): { viewBox: string; inv: number } {
  let scale: number;
  let cx: number;
  let cy: number;
  if (width >= 1200) {
    scale = 1;
    cx = 306;
    cy = 375;
  } else if (width >= 900) {
    scale = Math.min(width / 1180, height / 820);
    cx = 276;
    cy = 365;
  } else {
    scale = 0.75;
    cx = 405;
    cy = 840.65;
  }
  const vw = round1(width / scale);
  const vh = round1(height / scale);
  const vx = round1(cx - vw / 2);
  const vy = round1(cy - vh / 2);
  const actualScale = Math.max(width / vw, height / vh);
  return { viewBox: `${vx} ${vy} ${vw} ${vh}`, inv: 1 / actualScale };
}

/** Decorative flood-map illustration that fills the login background. */
export function Ambient() {
  const copy = useAuthCopy();
  const [size, setSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 830 : window.innerHeight,
  }));

  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  const { viewBox, inv } = layoutFor(size.width, size.height);
  const text = {
    strokeWidth: round1(4.5 * inv),
    smallSize: round1(16 * inv),
    smallSpace: round1(0.5 * inv),
    majorSize: round1(17 * inv),
    canalSize: round1(15 * inv),
  };

  const roads = (className: string) =>
    ROAD_PATHS.map((d) => <path key={`${className}-${d}`} className={className} d={d} />);

  return (
    <svg
      className="city-map"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={copy.mapLabel}
      focusable="false"
    >
      <defs>
        <clipPath id="chkMapAnkle">
          <ellipse cx="300" cy="370" rx="320" ry="300" />
          <ellipse cx="560" cy="540" rx="110" ry="70" />
        </clipPath>
        <clipPath id="chkMapKnee">
          <ellipse cx="250" cy="300" rx="120" ry="90" />
          <ellipse cx="180" cy="625" rx="150" ry="105" />
          <ellipse cx="95" cy="260" rx="115" ry="130" />
          <ellipse cx="300" cy="150" rx="90" ry="70" />
          <ellipse cx="230" cy="445" rx="130" ry="110" />
        </clipPath>
        <clipPath id="chkMapDeep">
          <ellipse cx="290" cy="140" rx="60" ry="45" />
          <ellipse cx="230" cy="450" rx="90" ry="75" />
        </clipPath>
      </defs>

      <rect className="map-bg" x="-560" y="-50" width="1700" height="900" />
      <g transform="rotate(-8 490 380)">
        <path className="map-block-b1" d={BLOCK_PATHS.b1} />
        <path className="map-block-b2" d={BLOCK_PATHS.b2} />
        <path className="map-block-b3" d={BLOCK_PATHS.b3} />
      </g>

      <g className="roads">{roads('map-road-edge')}</g>
      <g className="roads">{roads('map-road')}</g>
      <g clipPath="url(#chkMapAnkle)" className="map-flood-ankle">{roads('map-flood')}</g>
      <g clipPath="url(#chkMapKnee)" className="map-flood-knee">{roads('map-flood')}</g>
      <g clipPath="url(#chkMapDeep)" className="map-flood-deep">{roads('map-flood')}</g>

      <g className="water">
        <path d="M880,-20 L1150,-20 L1150,800 L825,800 C832,700 845,600 868,450 C880,330 862,200 880,-20 Z" />
        <path d="M655,-20 C680,60 745,140 778,230 C805,310 770,390 728,470 C690,545 650,630 652,800" />
        <circle cx="826" cy="150" r="33" />
        <ellipse cx="612" cy="566" rx="34" ry="24" />
      </g>
      <g className="map-bridges">
        <path d="M700,262 L815,292" />
        <path d="M640,548 L745,572" />
      </g>
      <g className="map-boundaries">
        <path d="M405,282 L560,286 L548,350" />
        <path d="M418,402 L552,400 L540,462" />
        <path d="M405,520 L565,512 L580,560" />
        <path d="M330,600 L470,598" />
        <path d="M415,282 L425,520" />
      </g>

      <path className="route-shadow" d={ROUTE} transform="translate(0 3)" />
      <path className="route-halo" d={ROUTE} />
      <path className="safe-route" d={ROUTE} />
      <circle className="route-start" cx="375" cy="196" r="10" />
      <g className="route-dest">
        <circle cx="598" cy="495" r="18" />
        <path d="M607,486 L589,493 L597,496 L600,504 Z" />
      </g>

      <text className="map-label" x="532" y="228" textAnchor="middle" fontFamily="Inter, Kantumruy Pro, system-ui, sans-serif" fontSize={text.smallSize} fontWeight="700" letterSpacing={text.smallSpace} strokeWidth={text.strokeWidth}>{copy.mapLabels.west}</text>
      <text className="map-label" x="240" y="320" textAnchor="middle" transform="rotate(-12 240 320)" fontFamily="Inter, Kantumruy Pro, system-ui, sans-serif" fontSize={text.smallSize} fontWeight="700" letterSpacing={text.smallSpace} strokeWidth={text.strokeWidth}>{copy.mapLabels.bazar}</text>
      <text className="map-label" x="330" y="640" textAnchor="middle" transform="rotate(-12 330 640)" fontFamily="Inter, Kantumruy Pro, system-ui, sans-serif" fontSize={text.majorSize} fontWeight="650" letterSpacing="0" strokeWidth={text.strokeWidth}>{copy.mapLabels.mao}</text>
      <text className="map-label map-label-water" x="735" y="420" textAnchor="middle" transform="rotate(-70 735 420)" fontFamily="Inter, Kantumruy Pro, system-ui, sans-serif" fontSize={text.majorSize} fontWeight="650" letterSpacing="0" fontStyle="italic" strokeWidth={text.strokeWidth}>{copy.mapLabels.river}</text>
      <text className="map-label map-label-water map-label-canal" x="786" y="405" textAnchor="middle" transform="rotate(78 786 405)" fontFamily="Inter, Kantumruy Pro, system-ui, sans-serif" fontSize={text.canalSize} fontWeight="700" letterSpacing={text.smallSpace} fontStyle="normal" strokeWidth={text.strokeWidth}>{copy.mapLabels.canal}</text>
    </svg>
  );
}
