import { VEHICLES } from '../../../lib/floodRisk';
import { spots } from '../../../services/floodData';
import { useAuthCopy } from '../copy';

const WET_NOW_CM = 5;
const MOTO_CLEARANCE_CM = VEHICLES.find((vehicle) => vehicle.key === 'moto')!.clearance;

interface LiveConditionsProps {
  rain: string;
}

/** Compact "right now" summary derived from the demo flood spots. */
export function LiveConditions({ rain }: LiveConditionsProps) {
  const copy = useAuthCopy();
  const wetNow = spots.filter((spot) => spot.d[0] >= WET_NOW_CM).length;
  const tooDeep = spots.filter((spot) => Math.max(...spot.d) >= MOTO_CLEARANCE_CM).length;

  return (
    <section className="live-conditions" aria-label={copy.live.label}>
      <div className="live-head">
        <span className="live-place">{copy.live.header}</span>
        <span className="live-badge">{copy.live.demo}</span>
      </div>
      <p className="live-line live-rain">
        <span className="live-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 16c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0" />
            <path d="M8 4 6.5 8M13 4l-1.5 4M18 4l-1.5 4" />
          </svg>
        </span>
        {rain}
      </p>
      <p className="live-line">{copy.live.waterNow(wetNow)}</p>
      <p className="live-line">{copy.live.tooDeep(tooDeep)}</p>
    </section>
  );
}
