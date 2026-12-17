import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { SHICON, SUB_KM } from '../../../data/places';
import { levelOf } from '../../../lib/floodRisk';
import type { FloodSpot, Place, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';

const DEPTH = { safe: 'var(--depth-dry)', watch: 'var(--depth-watch)', avoid: 'var(--depth-flooded)' } as const;

interface PlaceRowProps {
  target: Ref;
  /** Replaces the trailing distance (used for the "recent" clock icon); null hides it. */
  right?: ReactNode;
  /** Marks the nearest-shelter quick pick with a shelter icon and its dry-shelter line. */
  nearest?: boolean;
  onOpen: (ref: Ref) => void;
}

/** One tappable result row for a place, shelter or flood spot. */
export function PlaceRow({ target, right, nearest = false, onOpen }: PlaceRowProps) {
  const view = useView();
  const { copy, step } = view;
  const record = view.resolve(target);
  const distance = view.distance(record);
  let icon: IconName = 'pin';
  const style: CSSProperties = {};
  let subtitle: string;

  if (nearest) {
    icon = 'shelter';
    subtitle = copy.nearestShelterSub(distance);
  } else if (target.kind === 'h') {
    const shelter = record as Shelter;
    icon = SHICON[shelter.ty] as IconName;
    subtitle = copy.type[shelter.ty];
  } else if (target.kind === 's') {
    const spot = record as FloodSpot;
    const level = levelOf(spot.d[step]);
    icon = 'drop';
    style.color = DEPTH[level];
    subtitle = `${spot.d[step]} cm · ${copy[level]}`;
  } else {
    const sub = (record as Place).sub;
    subtitle = sub ? (view.lang === 'km' ? (SUB_KM[sub] ?? sub) : sub) : copy.type.p;
  }

  return (
    <button className={`row${nearest ? ' nearest' : ''}`} data-tour={nearest ? 'shelter' : undefined} onClick={() => onOpen(target)}>
      <span className="ic" style={style}>
        <Icon name={icon} />
      </span>
      <span>
        <span className="t">{view.nameOf(record)}</span>
        <span className="m">{subtitle}</span>
      </span>
      <span className="r">{right !== undefined ? right : distance}</span>
    </button>
  );
}
