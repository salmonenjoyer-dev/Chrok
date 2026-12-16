import { useEffect, useState } from 'react';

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

const BLOCK_TONES = [
  'b1', 'b2', 'b1', 'b1',
  'b1', 'b1', 'b1', 'b3',
  'b1', 'b1', 'b1', 'b2',
  'b2', 'b3', 'b2', 'b1',
];

const viewBoxFor = (width: number) => {
  if (width >= 1200) return '150 100 640 648.2';
  if (width >= 900) return '170 160 560 438.7';
  return '200 130 560 359.0';
};

/** Decorative street-map illustration for the auth story panel. */
export function Ambient() {
  const [viewBox, setViewBox] = useState(() =>
    viewBoxFor(typeof window === 'undefined' ? 1440 : window.innerWidth),
  );

  useEffect(() => {
    const onResize = () => setViewBox(viewBoxFor(window.innerWidth));
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  const roads = (className: string) =>
    ROAD_PATHS.map((d) => <path key={`${className}-${d}`} className={className} d={d} />);

  return (
    <div className="ambient" aria-hidden="true">
      <div className="aurora aurora-a" hidden />
      <div className="aurora aurora-b" hidden />
      <div className="rain rain-a" hidden />
      <div className="rain rain-b" hidden />
      <div className="depth-plane" hidden />
      <svg
        className="city-map"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <pattern id="chkMapBlocks" width="176" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(-8 490 380)">
            {BLOCK_TONES.map((tone, index) => (
              <rect
                key={index}
                className={`map-block map-block-${tone}`}
                x={(index % 4) * 44}
                y={Math.floor(index / 4) * 40}
                width="35"
                height="31"
                rx="3"
              />
            ))}
          </pattern>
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
        <rect x="-560" y="-50" width="1700" height="900" fill="url(#chkMapBlocks)" />

        <g className="roads">{roads('map-road-edge')}</g>
        <g className="roads">{roads('map-road')}</g>
        <g clipPath="url(#chkMapAnkle)" className="map-flood-ankle">{roads('map-flood')}</g>
        <g clipPath="url(#chkMapKnee)" className="map-flood-knee">{roads('map-flood')}</g>
        <g clipPath="url(#chkMapDeep)" className="map-flood-deep">{roads('map-flood')}</g>

        <g className="water">
          <path d="M880,-20 L1150,-20 L1150,800 L825,800 C832,700 845,600 868,450 C880,330 862,200 880,-20 Z" />
          <path d="M655,-20 C680,60 745,140 778,230 C805,310 770,390 728,470 C690,545 650,630 652,800" fill="none" strokeWidth="56" strokeLinecap="round" />
          <circle cx="826" cy="150" r="33" />
          <ellipse cx="612" cy="566" rx="34" ry="24" />
        </g>
        <g className="risk" />
        <g className="nodes" />
        <path className="map-bridge" d="M700,262 L815,292" />
        <path className="map-bridge" d="M640,548 L745,572" />

        <g className="map-boundaries">
          <path d="M405,282 L560,286 L548,350" />
          <path d="M418,402 L552,400 L540,462" />
          <path d="M405,520 L565,512 L580,560" />
          <path d="M330,600 L470,598" />
          <path d="M415,282 L425,520" />
        </g>

        <path className="route-shadow" d="M375,196 C390,250 405,290 400,330 C395,370 368,385 358,412 C350,440 385,470 432,487 C470,500 520,505 598,495" transform="translate(0 3)" />
        <path className="route-halo" d="M375,196 C390,250 405,290 400,330 C395,370 368,385 358,412 C350,440 385,470 432,487 C470,500 520,505 598,495" />
        <path className="safe-route" d="M375,196 C390,250 405,290 400,330 C395,370 368,385 358,412 C350,440 385,470 432,487 C470,500 520,505 598,495" />
        <circle className="route-start" cx="375" cy="196" r="10" />
        <g className="route-dest">
          <circle cx="598" cy="495" r="18" />
          <path d="M607,486 L589,493 L597,496 L600,504 Z" />
        </g>

        <text className="map-label" x="532" y="228" textAnchor="middle">CHROK WEST</text>
        <text className="map-label" x="240" y="320" textAnchor="middle" transform="rotate(-12 240 320)">BAZAR ROAD</text>
        <text className="map-label map-label-major" x="330" y="640" textAnchor="middle" transform="rotate(-12 330 640)">Mao Tse Toung Blvd</text>
        <text className="map-label map-label-water" x="735" y="420" textAnchor="middle" transform="rotate(-70 735 420)">Tonle Sap River</text>
        <text className="map-label map-label-water map-label-canal" x="786" y="405" textAnchor="middle" transform="rotate(78 786 405)">CANAL</text>

        <g className="map-chip chip-warn" transform="translate(292 405)">
          <rect x="-58" y="-18" width="116" height="36" rx="18" />
          <g className="chip-glyph" transform="translate(-45 -8.5) scale(.75)">
            <path d="M12 3 2 20h20z" />
            <path d="M12 10v4M12 17v.5" />
          </g>
          <text x="9" y="0" textAnchor="middle" dominantBaseline="central">26 cm</text>
        </g>
        <g className="map-chip chip-ok" transform="translate(578 548)">
          <rect x="-42" y="-18" width="84" height="36" rx="18" />
          <g className="chip-glyph" transform="translate(-36 -8.5) scale(.75)">
            <path d="m4 12 5 5L20 6" />
          </g>
          <text x="8" y="0" textAnchor="middle" dominantBaseline="central">7 cm</text>
        </g>
      </svg>
    </div>
  );
}
