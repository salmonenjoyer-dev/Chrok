import { useAuthCopy } from '../copy';

/* Field-instrument scene: a 0-50 cm staff gauge, a 7 cm flood and a step-through
   scooter whose 12 cm clearance and the water line line up with the gauge. */
const GAUGE_CM = 50;
const WATER_CM = 7;
const CLEARANCE_CM = 12;

const FEATURE_ICONS = [
  <>
    <path d="M2 7c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
    <path d="M2 12c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
    <path d="M2 17c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
  </>,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>,
  <>
    <path d="M21 3 3 10.5l7.5 3 3 7.5z" />
    <path d="m10.5 13.5 4-4" />
  </>,
];

interface Shop {
  x: number;
  w: number;
  top: number;
  tone: 'a' | 'b';
  floors: number;
  sign?: boolean;
  tank?: boolean;
  antenna?: boolean;
}

const PHONE_HOUSES: Shop[] = [
  { x: -8, w: 80, top: 124, tone: 'a', floors: 2, sign: true },
  { x: 66, w: 88, top: 104, tone: 'b', floors: 3, tank: true },
  { x: 148, w: 74, top: 120, tone: 'a', floors: 2, sign: true },
  { x: 216, w: 92, top: 100, tone: 'b', floors: 3, antenna: true },
  { x: 302, w: 96, top: 128, tone: 'a', floors: 2, sign: true },
];

const WIDE_HOUSES: Shop[] = [
  { x: -12, w: 96, top: 340, tone: 'a', floors: 2, sign: true },
  { x: 78, w: 108, top: 312, tone: 'b', floors: 3, tank: true },
  { x: 180, w: 88, top: 332, tone: 'a', floors: 2, sign: true },
  { x: 262, w: 112, top: 300, tone: 'b', floors: 3, antenna: true },
  { x: 368, w: 94, top: 330, tone: 'a', floors: 2, sign: true },
  { x: 456, w: 110, top: 306, tone: 'b', floors: 3, sign: true },
  { x: 560, w: 96, top: 336, tone: 'a', floors: 2, sign: true },
  { x: 650, w: 118, top: 312, tone: 'b', floors: 3, tank: true },
];

/* Rain is sparse in the top-left where the phone headline sits. */
const PHONE_RAIN: [number, number, number][] = [
  [286, 14, 20], [328, 36, 18], [370, 10, 22], [302, 68, 16], [354, 62, 20],
  [318, 108, 18], [378, 96, 22], [272, 136, 16], [340, 144, 20], [384, 160, 16],
  [248, 112, 15], [292, 168, 14],
];

const WIDE_RAIN: [number, number, number][] = [
  [404, 20, 26], [452, 58, 22], [502, 14, 28], [548, 78, 22], [592, 30, 26],
  [644, 96, 22], [694, 18, 28], [734, 70, 24], [462, 132, 22], [524, 150, 24],
  [578, 118, 22], [636, 162, 24], [702, 138, 24], [744, 188, 22], [420, 206, 22],
  [498, 228, 22], [562, 200, 26], [628, 242, 22], [688, 214, 24], [736, 256, 24],
  [390, 276, 20], [456, 288, 22], [532, 288, 20],
  [58, 336, 22], [112, 300, 20], [176, 322, 22], [244, 336, 20],
];

/** Split a label such as "12 cm clearance" into two balanced lines for the phone plate. */
function splitLabel(label: string): [string, string] {
  const words = label.trim().split(/\s+/);
  if (words.length < 2) return [label, ''];
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function Shops({ houses, base }: { houses: Shop[]; base: number }) {
  return (
    <g className="hero-houses">
      {houses.map((house) => {
        const storeH = base - house.top;
        const balconyY = Math.round(house.top + storeH * 0.5);
        const upperTop = house.top + 8;
        const upperBottom = balconyY - 5;
        const rows = Math.max(1, house.floors - 1);
        const rowGap = 5;
        const winH = Math.max(9, (upperBottom - upperTop - rowGap * (rows - 1)) / rows);
        const cols = Math.max(2, Math.round(house.w / 28));
        const colGap = 6;
        const winW = (house.w - 14 - colGap * (cols - 1)) / cols;
        const signW = Math.min(house.w * 0.55, 52);
        const signX = house.x + (house.w - signW) / 2;
        const shutterX = house.x + 8;
        const shutterY = balconyY + 19;
        const shutterW = house.w - 16;
        const shutterH = Math.max(8, base - shutterY - 2);
        return (
          <g key={house.x}>
            <rect
              className={`hero-house hero-house-${house.tone}`}
              x={house.x}
              y={house.top}
              width={house.w}
              height={base - house.top}
            />
            <rect
              className={`hero-house hero-house-${house.tone}`}
              x={house.x - 1}
              y={house.top - 4}
              width={house.w + 2}
              height={5}
            />
            {Array.from({ length: rows * cols }, (_, i) => {
              const col = i % cols;
              const row = Math.floor(i / cols);
              const x = house.x + 7 + col * (winW + colGap);
              const y = upperTop + row * (winH + rowGap);
              return (
                <g key={i}>
                  <rect className="hero-window" x={x} y={y} width={winW} height={winH} rx={1} />
                  <line className="hero-louver" x1={x + 2} y1={y + winH * 0.55} x2={x + winW - 2} y2={y + winH * 0.55} />
                </g>
              );
            })}
            <rect className="hero-awning" x={house.x + 2} y={balconyY} width={house.w - 4} height={3} rx={1} />
            <path
              className="hero-balcony"
              d={`M${house.x + 5} ${balconyY}v-4 M${house.x + house.w / 2} ${balconyY}v-4 M${house.x + house.w - 5} ${balconyY}v-4`}
            />
            {house.sign && (
              <rect className="hero-sign" x={signX} y={balconyY + 5} width={signW} height={7} rx={1} />
            )}
            <rect className="hero-shutter" x={shutterX} y={shutterY} width={shutterW} height={shutterH} />
            <path
              className="hero-louver"
              d={`M${shutterX + 3} ${shutterY + shutterH * 0.35}H${shutterX + shutterW - 3} M${shutterX + 3} ${shutterY + shutterH * 0.7}H${shutterX + shutterW - 3}`}
            />
            {house.tank && (
              <g className="hero-rooftop">
                <rect x={house.x + house.w * 0.58} y={house.top - 16} width={16} height={12} rx={3} />
                <line x1={house.x + house.w * 0.58 + 3} y1={house.top - 4} x2={house.x + house.w * 0.58 + 3} y2={house.top} />
                <line x1={house.x + house.w * 0.58 + 13} y1={house.top - 4} x2={house.x + house.w * 0.58 + 13} y2={house.top} />
              </g>
            )}
            {house.antenna && (
              <path
                className="hero-antenna"
                d={`M${house.x + 16} ${house.top - 4}v-22 M${house.x + 10} ${house.top - 14}h12 M${house.x + 12} ${house.top - 8}h8`}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

function Rain({ lines }: { lines: [number, number, number][] }) {
  return (
    <g className="hero-rain">
      {lines.map(([x, y, len], i) => (
        <line key={i} x1={x} y1={y} x2={x - 5} y2={y + len} />
      ))}
    </g>
  );
}

function Gauge({ x, groundY, unit, fontSize }: { x: number; groundY: number; unit: number; fontSize: number }) {
  const postW = 7;
  return (
    <g className="hero-gauge">
      <g transform={`translate(${x} ${groundY}) scale(${unit} ${-unit})`}>
        <rect className="hero-gauge-cap" x={-0.8} y={GAUGE_CM} width={postW + 1.6} height={2.4} rx={0.8} />
        <rect className="hero-gauge-post" x={0} y={0} width={postW} height={GAUGE_CM} rx={1} />
        {[0, 20, 40].map((cm) => (
          <rect key={cm} className="hero-gauge-band" x={0.35} y={cm + 0.35} width={2.6} height={9.3} />
        ))}
        {Array.from({ length: GAUGE_CM + 1 }, (_, cm) => {
          const major = cm % 5 === 0;
          return (
            <line
              key={cm}
              className={`hero-gauge-tick${major ? ' major' : ''}`}
              x1={major ? 3.9 : 4.9}
              y1={cm}
              x2={6.55}
              y2={cm}
            />
          );
        })}
      </g>
      {Array.from({ length: 6 }, (_, i) => i * 10).map((cm) => (
        <text
          key={cm}
          className="hero-gauge-num"
          x={x - 3}
          y={groundY - cm * unit + fontSize * 0.35}
          fontSize={fontSize}
          textAnchor="end"
        >
          {cm}
        </text>
      ))}
    </g>
  );
}

function Motorbike({
  originX, groundY, unit, clearanceLocal = CLEARANCE_CM,
}: {
  originX: number; groundY: number; unit: number; clearanceLocal?: number;
}) {
  return (
    <g className="hero-bike" transform={`translate(${originX} ${groundY}) scale(${unit} ${-unit})`}>
      <circle className="hero-bike-tire" cx="0" cy="22" r="18.5" />
      <circle className="hero-bike-tire" cx="120" cy="22" r="18.5" />
      <circle className="hero-bike-rim" cx="0" cy="22" r="10.5" />
      <circle className="hero-bike-rim" cx="120" cy="22" r="10.5" />
      <path
        className="hero-bike-spoke"
        d="M-10.5 22H10.5 M0 32.5V11.5 M-7.4 29.4L7.4 14.6 M-7.4 14.6L7.4 29.4"
      />
      <path
        className="hero-bike-spoke"
        d="M109.5 22H130.5 M120 32.5V11.5 M112.6 29.4L127.4 14.6 M112.6 14.6L127.4 29.4"
      />
      <circle className="hero-bike-hub" cx="0" cy="22" r="3.4" />
      <circle className="hero-bike-hub" cx="120" cy="22" r="3.4" />

      <path className="hero-bike-fender" d="M-26 32Q-25 50 0 51Q25 50 26 32" />
      <path className="hero-bike-fender" d="M94 32Q95 50 120 51Q145 50 146 32" />

      <path className="hero-bike-rack" d="M-30 61H0 M-30 65H0 M-24 61L-20 50 M-6 61L-2 51" />
      <rect className="hero-bike-body" x="-32" y="57" width="5" height="7" rx="1.6" />

      <path className="hero-bike-tube" d="M120 22L113 78" />

      <path className="hero-bike-body" d="M86 34L89 58Q92 74 104 81L122 84L112 54L104 32Z" />
      <path className="hero-bike-inner" d="M93 39Q95 58 104 68Q110 75 117 78" />

      <path className="hero-bike-body" d="M44 31L90 34L94 39L46 37Z" />
      <path className="hero-bike-body" d="M0 65L44 66L50 58Q47 47 34 45L14 46Q2 51 0 60Z" />

      <rect className="hero-bike-muted" x="50" y="17" width="28" height="15" rx="5" />
      {/* Lowest part of the engine/exhaust sits exactly on the 12 cm clearance line. */}
      <rect className="hero-bike-muted" x="10" y={clearanceLocal} width="38" height="8" rx="3.5" />
      <path className="hero-bike-muted-stroke" d="M46 16H58" />

      <path className="hero-bike-body" d="M-5 66L52 67Q60 67 62 72L61 77Q59 80 53 80L4 79Q-5 78 -6 72Z" />
      <path className="hero-bike-seam" d="M2 73H54" />

      <path className="hero-bike-tube" d="M118 82L113 98L98 101" />
      <path className="hero-bike-muted-stroke" d="M113 98L115 107" />
      <ellipse className="hero-bike-body" cx="115" cy="109" rx="3.6" ry="2.6" />

      <circle className="hero-bike-lens" cx="126" cy="80" r="8.5" />
      <circle className="hero-bike-lens-inner" cx="126" cy="80" r="2.8" />
    </g>
  );
}

function Ripples({ width, waterY, groundY }: { width: number; waterY: number; groundY: number }) {
  const y = waterY + (groundY - waterY) * 0.48;
  return (
    <g className="hero-ripples">
      <line className="hero-ripple-line" x1="8" y1={y} x2={width - 8} y2={y} />
      <path d={`M${width * 0.12} ${y - 4}h${width * 0.05} M${width * 0.32} ${y + 3}h${width * 0.04} M${width * 0.66} ${y - 3}h${width * 0.05}`} />
    </g>
  );
}

function WaterTag({
  x, y, w, h, label, fontSize, leaderFrom, waterY,
}: {
  x: number; y: number; w: number; h: number; label: string; fontSize: number; leaderFrom: number; waterY: number;
}) {
  return (
    <g className="hero-water-tag">
      <line className="hero-water-tag-leader" x1={leaderFrom} y1={waterY} x2={x} y2={y + h / 2} />
      <rect className="hero-water-tag-plate" x={x} y={y} width={w} height={h} rx={h / 2.4} />
      <text
        className="hero-water-tag-text"
        x={x + w / 2}
        y={y + h / 2 + fontSize * 0.35}
        fontSize={fontSize}
        textAnchor="middle"
      >
        {label}
      </text>
    </g>
  );
}

function PhoneScene({ clearance, water }: { clearance: string; water: string }) {
  const groundY = 228;
  const unit = 1.34;
  const waterY = groundY - WATER_CM * unit;
  const clearY = groundY - CLEARANCE_CM * unit;
  const gaugeX = 40;
  const postRight = gaugeX + 7 * unit;
  const [line1, line2] = splitLabel(clearance);
  const tagX = gaugeX + 7.8 * unit + 4;
  const plateW = 70;
  const plateH = 34;
  const plateY = clearY - plateH - 8;
  return (
    <svg className="hero-art hero-art-phone" viewBox="0 0 390 240" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <Shops houses={PHONE_HOUSES} base={groundY} />
      <Rain lines={PHONE_RAIN} />
      <rect className="hero-ground" x="0" y={groundY} width="390" height={240 - groundY} />
      <line className="hero-street-line" x1="0" y1={groundY} x2="390" y2={groundY} />
      <Motorbike originX={169} groundY={groundY} unit={unit} />
      <rect className="hero-water" x="0" y={waterY} width="390" height={groundY - waterY} />
      <Ripples width={390} waterY={waterY} groundY={groundY} />
      <Gauge x={gaugeX} groundY={groundY} unit={unit} fontSize={12} />
      <line className="hero-waterline" x1="0" y1={waterY} x2="390" y2={waterY} />
      <line className="hero-clearance-line" x1={postRight} y1={clearY} x2="390" y2={clearY} />
      <WaterTag
        x={tagX}
        y={clearY + 2}
        w={44}
        h={18}
        label={water}
        fontSize={13}
        leaderFrom={postRight}
        waterY={waterY}
      />
      <g className="hero-clearance-label">
        <line className="hero-clearance-leader" x1={tagX + plateW / 2} y1={plateY + plateH} x2={tagX + plateW / 2} y2={clearY} />
        <rect className="hero-clearance-plate" x={tagX} y={plateY} width={plateW} height={plateH} rx="5" />
        <text className="hero-clearance-text" x={tagX + plateW / 2} y={plateY + 13.5} fontSize="13" textAnchor="middle">{line1}</text>
        {line2 && (
          <text className="hero-clearance-text sub" x={tagX + plateW / 2} y={plateY + 27.5} fontSize="13" textAnchor="middle">{line2}</text>
        )}
      </g>
    </svg>
  );
}

function WideScene({
  variant, clearance, water,
}: {
  variant: 'tablet' | 'wide'; clearance: string; water: string;
}) {
  const tablet = variant === 'tablet';
  const groundY = 490;
  const unit = tablet ? 2 : 2.5;
  const gaugeUnit = tablet ? 2 : 3.375;
  const gaugeX = tablet ? 54 : 38;
  const bikeX = tablet ? 405 : 252.75;
  const gaugeFont = tablet ? 10.5 : 14;
  const clearanceFont = tablet ? 10.5 : 10;
  const waterY = groundY - WATER_CM * gaugeUnit;
  const clearY = groundY - CLEARANCE_CM * gaugeUnit;
  const postRight = gaugeX + 7 * gaugeUnit;
  const tagX = tablet ? 88 : gaugeX + 7.8 * gaugeUnit + 8;
  const tagW = tablet ? 38 : 48;
  const tagH = tablet ? 15 : 18;
  const tagFont = tablet ? 8.6 : 10;
  const plateW = tablet
    ? Math.max(96, clearance.length * clearanceFont * 0.56 + 18)
    : clearance.length * clearanceFont * 0.56 + 18;
  const plateH = tablet ? 20 : 24;
  const plateX = tablet ? tagX + tagW + 22 : tagX;
  const plateY = clearY - plateH - 7;
  return (
    <svg
      className={`hero-art hero-art-${variant}`}
      viewBox={tablet ? '0 0 760 520' : '0 145 640 440'}
      preserveAspectRatio={tablet ? 'xMidYMax slice' : 'xMidYMid meet'}
      aria-hidden="true"
      focusable="false"
    >
      <Shops houses={WIDE_HOUSES} base={groundY} />
      <Rain lines={WIDE_RAIN} />
      <rect className="hero-ground" x="0" y={groundY} width="760" height={520 - groundY} />
      <line className="hero-street-line" x1="0" y1={groundY} x2="760" y2={groundY} />
      <Motorbike
        originX={bikeX}
        groundY={groundY}
        unit={unit}
        clearanceLocal={CLEARANCE_CM * gaugeUnit / unit}
      />
      <rect className="hero-water" x="0" y={waterY} width="760" height={groundY - waterY} />
      <Ripples width={760} waterY={waterY} groundY={groundY} />
      <Gauge x={gaugeX} groundY={groundY} unit={gaugeUnit} fontSize={gaugeFont} />
      <line className="hero-waterline" x1="0" y1={waterY} x2="760" y2={waterY} />
      <line className="hero-clearance-line" x1={postRight} y1={clearY} x2="760" y2={clearY} />
      <WaterTag
        x={tagX}
        y={waterY - tagH * 0.45}
        w={tagW}
        h={tagH}
        label={water}
        fontSize={tagFont}
        leaderFrom={postRight}
        waterY={waterY}
      />
      <g className="hero-clearance-label">
        <line className="hero-clearance-leader" x1={plateX + plateW / 2} y1={plateY + plateH} x2={plateX + plateW / 2} y2={clearY} />
        <rect className="hero-clearance-plate" x={plateX} y={plateY} width={plateW} height={plateH} rx="4" />
        <text
          className="hero-clearance-text"
          x={plateX + plateW / 2}
          y={plateY + plateH / 2 + clearanceFont * 0.35}
          fontSize={clearanceFont}
          textAnchor="middle"
        >
          {clearance}
        </text>
      </g>
    </svg>
  );
}

interface HeroBannerProps {
  headline: string;
  clearance: string;
  water: string;
}

/** Decorative field-instrument hero art, headline and feature chips for the auth screens. */
export function HeroBanner({ headline, clearance, water }: HeroBannerProps) {
  const copy = useAuthCopy();

  return (
    <div className="hero-banner">
      <div className="hero-copy">
        <p className="hero-headline">{headline}</p>
      </div>

      <div className="hero-stage" aria-hidden="true">
        <PhoneScene clearance={clearance} water={water} />
        <WideScene variant="tablet" clearance={clearance} water={water} />
        <WideScene variant="wide" clearance={clearance} water={water} />
      </div>

      <aside className="auth-features" aria-label={copy.featuresLabel}>
        {copy.features.map((label, index) => (
          <div className="auth-feature" key={label}>
            <span className="auth-feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {FEATURE_ICONS[index]}
              </svg>
            </span>
            {label}
          </div>
        ))}
      </aside>
    </div>
  );
}
