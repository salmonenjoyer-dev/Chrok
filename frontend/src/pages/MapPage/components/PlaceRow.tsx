import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { SHICON } from '../../../data/places';
import { levelOf } from '../../../lib/floodRisk';
import type { FloodSpot, Place, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';

const DEPTH = { safe: 'var(--depth-dry)', watch: 'var(--depth-watch)', avoid: 'var(--depth-flooded)' } as const;

interface PlaceRowProps {
  target: Ref;
  /** Replaces the trailing distance (used for the "recent" clock icon). */
  right?: ReactNode;
  onOpen: (ref: Ref) => void;
}

/** One tappable result row for a place, shelter or flood spot. */
export function PlaceRow({ target, right, onOpen }: PlaceRowProps) {
  const view = useView();
  const { copy, step } = view;
  const record = view.resolve(target);
  let icon: IconName = 'pin';
  const style: CSSProperties = {};
  let subtitle: string;

  if (target.kind === 'h') {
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
    subtitle = (record as Place).sub || copy.type.p;
  }

  return (
    <button className="row" onClick={() => onOpen(target)}>
      <span className="ic" style={style}>
        <Icon name={icon} />
      </span>
      <span>
        <span className="t">{view.nameOf(record)}</span>
        <span className="m">{subtitle}</span>
      </span>
      <span className="r">{right ?? view.distance(record)}</span>
    </button>
  );
}
