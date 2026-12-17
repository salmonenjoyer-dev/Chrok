import { useLayoutEffect, useRef, useState } from 'react';
import { LiveConditions } from './LiveConditions';

/* Field-instrument scene: a 0-50 cm staff gauge, a 7 cm flood and a step-through
   scooter whose 12 cm clearance and the water line line up with the gauge. */
const GAUGE_CM = 50;
const WATER_CM = 7;
const CLEARANCE_CM = 12;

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

function Gauge({
  x, groundY, unit, fontSize, labelsRight = false,
}: {
  x: number; groundY: number; unit: number; fontSize: number; labelsRight?: boolean;
}) {
  const postW = 7;
  return (
    <g className="hero-gauge">
      <g transform={`translate(${x} ${groundY}) scale(${unit} ${-unit})`}>
        <rect className="hero-gauge-cap" x={labelsRight ? 0 : -0.8} y={GAUGE_CM} width={postW + (labelsRight ? 0 : 1.6)} height={2.4} rx={0.8} />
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
          x={labelsRight ? x + postW * unit + 3 : x - 3}
          y={groundY - cm * unit + fontSize * 0.35}
          fontSize={fontSize}
          textAnchor={labelsRight ? 'start' : 'end'}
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

      <path
        className="hero-bike-fender"
        d="M-24.02 33.2C-19.67 42.53 -10.3 48.5 0 48.5C10.3 48.5 19.67 42.53 24.02 33.2"
      />
      <path
        className="hero-bike-fender"
        d="M95.98 33.2C100.33 42.53 109.7 48.5 120 48.5C130.3 48.5 139.67 42.53 144.02 33.2"
      />

      <path className="hero-bike-swingarm" d="M0 22L48 24.3" />
      {/* Engine and exhaust bottoms sit on local y = clearanceLocal so the gauge's 12 cm line touches them. */}
      <rect className="hero-bike-muted" x="46" y={clearanceLocal} width="26" height={34 - clearanceLocal} rx="4" />
      <rect className="hero-bike-muted" x="8" y={clearanceLocal} width="34" height="9.5" rx="4.75" />
      <path
        className="hero-bike-muted-stroke"
        d={`M49 ${clearanceLocal + 4.9}C45 ${clearanceLocal + 4.3} 44 ${clearanceLocal + 4.4} 40 ${clearanceLocal + 4.5}`}
      />
      <path className="hero-bike-seam" d={`M16 ${clearanceLocal + 4.75}H37`} />
      <circle className="hero-bike-inner" cx="58" cy="23.5" r="4.5" />

      {/* Slim rear side panel sweeping into the floor, leg shield and steering head, all one closed body. */}
      <path
        className="hero-bike-body"
        d="M-25 63.5C-8 64.3 20 64.3 38 63.5C45 63 51 56 56 47.5C60 40.5 67 36.5 76 35.5L88 35.5C90 35.5 92 36.5 93.5 39.5C96 49 98.5 63 104 75C106 80 111 83 117 84C119.5 85 121 83.5 121 80C118 74 114.5 67 110.5 58C107.5 51 103 43 99 36C98 33.5 97 31 95 29.5L70 28.5C65 28.5 60 29.5 56 32.5C51 36 47.5 41.5 43 46.5C39 50.5 34 51.5 28 50.5C21 50.5 12 50.2 5 50C-3 50.2 -11 49.4 -17 47.2C-21.5 53 -25 58 -25 63.5Z"
      />
      <path className="hero-bike-inner" d="M96.5 42C98.5 53 101.5 65 107 75" />
      <path className="hero-bike-seam" d="M73 32H88" />

      <path className="hero-bike-rack" d="M-30.5 65.5H-24M-29.5 68.5H-24M-30.5 65.5V68.5M-30 65.5L-25 63.2" />
      <ellipse className="hero-bike-tail" cx="-22.8" cy="55" rx="1.4" ry="3.6" />

      {/* Long low padded seat resting directly on the rear panel. */}
      <path
        className="hero-bike-seat"
        d="M-25.5 63C-27.8 65 -26.8 68.2 -23 69.4C-11 71.6 11 72.5 26 72.1C32 71.9 36.2 70.7 38.6 68.5C40 66.8 39 64.3 36.5 63.3C24 63 5 63 -12 63C-17 63 -22 63 -25.5 63Z"
      />
      <path className="hero-bike-seam" d="M-22 63.2C-6 63.5 20 63.5 36.5 63.2" />

      <path className="hero-bike-tube" d="M118 84L120 22" />
      <path className="hero-bike-tube" d="M118 84L109 99L93 101" />
      <path className="hero-bike-muted-stroke" d="M110.5 97L112.5 106.6" />
      <ellipse className="hero-bike-body" cx="112.5" cy="109" rx="3.6" ry="2.6" />

      <circle className="hero-bike-lens" cx="126.5" cy="82" r="8.5" />
      <circle className="hero-bike-lens-inner" cx="126.5" cy="82" r="2.8" />

      <circle className="hero-bike-hub" cx="0" cy="22" r="3.4" />
      <circle className="hero-bike-hub" cx="120" cy="22" r="3.4" />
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

/* Mobile art is laid out in CSS pixels so labels keep their 12px size at every width. */
function approxTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    width += fontSize * (code >= 0x1780 && code <= 0x17ff ? 0.72 : 0.54);
  }
  return width;
}

function mobileHouses(w: number, groundY: number, minTop: number): Shop[] {
  const tile = w < 600 ? 86 : 104;
  const widths = [0.94, 1.08, 0.88, 1.0, 0.92, 0.86];
  const heights = [0.8, 0.98, 0.86, 1.0, 0.72, 0.9];
  const floors = [2, 3, 2, 3, 2, 3];
  const maxH = Math.max(36, groundY - minTop);
  const houses: Shop[] = [];
  let x = -12;
  for (let i = 0; x < w + 8 && i < 40; i++) {
    const hw = widths[i % widths.length] * tile;
    houses.push({
      x,
      w: hw,
      top: groundY - heights[i % heights.length] * maxH,
      tone: i % 2 ? 'b' : 'a',
      floors: floors[i % floors.length],
      sign: i % 2 === 0,
      tank: i % 4 === 1,
      antenna: i % 4 === 3,
    });
    x += hw - 6;
  }
  return houses;
}

function mobileRain(w: number, h: number, calmRight: number, calmBottom: number): [number, number, number][] {
  const lines: [number, number, number][] = [];
  const count = Math.round(w / 48);
  for (let i = 0; i < count; i++) {
    const x = 8 + (((i * 79 + 31) % 100) / 100) * (w - 16);
    const y = 4 + (((i * 43 + 17) % 100) / 100) * (h * 0.68);
    if (x < calmRight && y < calmBottom) continue;
    lines.push([x, y, 13 + (i % 4) * 3]);
  }
  return lines;
}

const BIKE_W = 180.5;
const BIKE_RIGHT = 148.5;
const BIKE_TOP = 111.6;

function MobileScene({ clearance, water }: { clearance: string; water: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 390, h: 268 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const w = Math.max(1, size.w);
  const h = Math.max(1, size.h);
  const tablet = w >= 600;
  const pad = tablet ? 24 : 16;
  const gaugeFont = tablet ? 12 : 10.5;
  const tagFont = tablet ? 13 : 12;
  const groundY = h - 18;

  const headlineFont = tablet
    ? Math.min(38, Math.max(30, w * 0.046))
    : Math.min(30, Math.max(28, w * 0.075));
  const kmFont = tablet
    ? Math.min(30, Math.max(24, w * 0.034))
    : Math.min(24, Math.max(21, w * 0.058));
  const headlineMaxW = tablet ? Math.min(360, w * 0.46) : Math.min(280, w * 0.74);
  const headlineRight = pad + headlineMaxW;
  const headlineBottom = (tablet ? 22 : 16) + 2 * Math.max(headlineFont * 1.02, kmFont * 1.34);
  const calmBottom = headlineBottom + 4;

  const lines = tablet ? [clearance] : splitLabel(clearance);
  const lineWidths = lines.map((line) => approxTextWidth(line, tagFont));
  const plateW = Math.max(...lineWidths) + (tablet ? 12 : 8);
  const plateH = tablet ? 28 : 36;
  const waterW = approxTextWidth(water, tagFont) + (tablet ? 12 : 8);
  const waterH = tablet ? 22 : 20;
  const labelW = gaugeFont * 1.25;

  const uBelow = (groundY - calmBottom - 10) / BIKE_TOP;
  const uAbs = (groundY - 12) / BIKE_TOP;
  const uClear = (w - pad - headlineRight - 8) / BIKE_W;
  const uPlate = (w - 2 * pad - plateW - 3) / BIKE_W;
  const uWater = (w - 2 * pad - (3 + labelW + 5 + waterW + 3)) / (7 + BIKE_W);
  const unit = Math.max(0.5, Math.min(uAbs, tablet ? Math.max(uBelow, uClear) : Math.min(uBelow, uPlate, uWater)));

  const waterY = groundY - WATER_CM * unit;
  const clearY = groundY - CLEARANCE_CM * unit;
  const gaugeRight = pad + 7 * unit + 3 + labelW;
  const waterTagX = gaugeRight + (tablet ? 8 : 7);
  const leaderX = gaugeRight + 4;
  const gaugeTop = Math.min(groundY - 52.4 * unit, groundY - GAUGE_CM * unit - gaugeFont * 0.65);
  const originX = w - pad - BIKE_RIGHT * unit;
  const bikeLeft = originX - 32 * unit;
  const plateY = tablet
    ? clearY - plateH / 2
    : gaugeTop - 10 - plateH;
  const plateX = tablet
    ? (waterTagX + waterW + bikeLeft) / 2 - plateW / 2
    : pad;
  const houses = mobileHouses(w, groundY, calmBottom + 10 + 27);
  const rain = mobileRain(w, h, headlineRight, calmBottom);

  return (
    <svg
      ref={ref}
      className="hero-art hero-art-phone"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <Shops houses={houses} base={groundY} />
      <Rain lines={rain} />
      <rect className="hero-ground" x="0" y={groundY} width={w} height={h - groundY} />
      <line className="hero-street-line" x1="0" y1={groundY} x2={w} y2={groundY} />
      <Motorbike originX={originX} groundY={groundY} unit={unit} />
      <rect className="hero-water" x="0" y={waterY} width={w} height={groundY - waterY} />
      <Ripples width={w} waterY={waterY} groundY={groundY} />
      <line className="hero-waterline" x1="0" y1={waterY} x2={w} y2={waterY} />
      <Gauge x={pad} groundY={groundY} unit={unit} fontSize={gaugeFont} labelsRight />
      <line className="hero-clearance-line" x1={leaderX} y1={clearY} x2={w} y2={clearY} />
      {!tablet && <line className="hero-clearance-leader" x1={leaderX} y1={plateY + plateH} x2={leaderX} y2={clearY} />}
      {!tablet && <circle className="hero-clearance-dot" cx={leaderX} cy={clearY} r={1.6} />}
      <g className="hero-clearance-label">
        <rect className="hero-clearance-plate" x={plateX} y={plateY} width={plateW} height={plateH} rx="4" />
        {lines.map((line, index) =>
          line ? (
            <text
              key={index}
              className={`hero-clearance-text${index > 0 ? ' sub' : ''}`}
              x={plateX + plateW / 2}
              y={tablet ? plateY + plateH / 2 + tagFont * 0.35 : plateY + (index === 0 ? 13 : 30)}
              fontSize={tagFont}
              textAnchor="middle"
            >
              {line}
            </text>
          ) : null,
        )}
      </g>
      <WaterTag
        x={waterTagX}
        y={clearY + 2}
        w={waterW}
        h={waterH}
        label={water}
        fontSize={tagFont}
        leaderFrom={waterTagX}
        waterY={waterY}
      />
    </svg>
  );
}

function WideScene({
  variant, clearance, water,
}: {
  variant: 'tablet' | 'wide'; clearance: string; water: string;
}) {
  const tablet = variant === 'tablet';
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 640, h: 440 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || tablet) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tablet]);

  const scale = Math.max(0.01, Math.min(size.w / 640, size.h / 440));
  const groundY = 490;
  const unit = tablet ? 2 : 2.5;
  const gaugeUnit = tablet ? 2 : 3.375;
  const gaugeX = tablet ? 54 : 38;
  const bikeX = tablet ? 405 : 252.75;
  const postRight = gaugeX + 7 * gaugeUnit;
  const gaugeRight = gaugeX + 7.8 * gaugeUnit;
  const waterY = groundY - WATER_CM * gaugeUnit;
  const clearY = groundY - CLEARANCE_CM * gaugeUnit;

  const gaugeFont = tablet ? 10.5 : Math.max(14, 10.1 / scale);
  const tagFont = tablet ? 10 : Math.max(10, 12.1 / scale);
  const clearanceFont = tablet ? 10.5 : tagFont;
  const bikeLeft = bikeX - 32 * unit;
  const gapW = bikeLeft - gaugeRight;
  const maxPlateW = gapW - 4 / scale;
  const lines = tablet || approxTextWidth(clearance, clearanceFont) + 10 / scale <= maxPlateW
    ? [clearance]
    : splitLabel(clearance).filter(Boolean);
  const plateW = tablet
    ? Math.max(96, clearance.length * clearanceFont * 0.56 + 18)
    : Math.min(Math.max(...lines.map((line) => approxTextWidth(line, clearanceFont))) + 24 / scale, maxPlateW);
  const plateH = tablet ? 20 : lines.length > 1 ? 36 / scale : Math.max(24, 22 / scale);
  const plateX = tablet
    ? postRight + 22
    : (gaugeRight + bikeLeft) / 2 - plateW / 2;
  const plateY = clearY - plateH / 2;
  const waterW = tablet ? 38 : Math.max(48, approxTextWidth(water, tagFont) + 20 / scale);
  const waterH = tablet ? 15 : Math.max(18, 20 / scale);
  const tagX = tablet ? 88 : gaugeX + 7.8 * gaugeUnit + 8;
  const waterTagY = tablet ? waterY - waterH * 0.45 : clearY + plateH / 2 + 2 / scale;

  return (
    <svg
      ref={ref}
      className={`hero-art hero-art-${variant}`}
      viewBox={tablet ? '0 0 760 520' : '0 145 640 440'}
      preserveAspectRatio={tablet ? 'xMidYMax slice' : 'xMinYMax meet'}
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
        y={waterTagY}
        w={waterW}
        h={waterH}
        label={water}
        fontSize={tagFont}
        leaderFrom={postRight}
        waterY={waterY}
      />
      <g className="hero-clearance-label">
        <rect className="hero-clearance-plate" x={plateX} y={plateY} width={plateW} height={plateH} rx="4" />
        {lines.map((line, index) => (
          <text
            key={index}
            className={`hero-clearance-text${index > 0 ? ' sub' : ''}`}
            x={plateX + plateW / 2}
            y={lines.length > 1
              ? plateY + (index === 0 ? 13 : 30) / scale
              : plateY + plateH / 2 + clearanceFont * 0.35}
            fontSize={clearanceFont}
            textAnchor="middle"
          >
            {line}
          </text>
        ))}
      </g>
    </svg>
  );
}

interface HeroBannerProps {
  headline: string;
  clearance: string;
  water: string;
  rain: string;
}

/** Decorative field-instrument hero art, headline and live conditions card for the auth screens. */
export function HeroBanner({ headline, clearance, water, rain }: HeroBannerProps) {
  return (
    <div className="hero-banner">
      <div className="hero-copy">
        <p className="hero-headline">{headline}</p>
      </div>

      <div className="hero-stage" aria-hidden="true">
        <MobileScene clearance={clearance} water={water} />
        <WideScene variant="wide" clearance={clearance} water={water} />
      </div>

      <LiveConditions rain={rain} />
    </div>
  );
}
