import { useState } from 'react';
import { Icon } from '../../../components/Icon';
import { distanceMeters } from '../../../lib/geometry';
import { HOME, shelters, spots } from '../../../services/floodData';
import type { Ref } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

interface NearbyCardProps {
  category: number;
  installAvailable: boolean;
  defaultOpen?: boolean;
  onSelectCategory: (index: number) => void;
  onOpen: (ref: Ref) => void;
  onInstall: () => void;
}

const shelterRefs = (): Ref[] => shelters.map((_, i) => ({ kind: 'h', i }));

/** Collapsible Nearby Shelters & Water Points card: shelters, water points and flood alerts. */
export function NearbyCard({ category, installAvailable, defaultOpen = false, onSelectCategory, onOpen, onInstall }: NearbyCardProps) {
  const { copy, step } = useView();
  const [open, setOpen] = useState(defaultOpen);
  const floodRefs = (): Ref[] =>
    spots.map((_, i): Ref => ({ kind: 's', i })).sort((a, b) => spots[b.i].d[step] - spots[a.i].d[step]);
  const list =
    category < 0
      ? null
      : category === 3
        ? floodRefs()
        : shelterRefs().filter(
            (ref) =>
              category === 0 ||
              (category === 1 && shelters[ref.i].ty === 'P') ||
              (category === 2 && shelters[ref.i].ty === 'K'),
          );
  const alerts = floodRefs().slice(0, 3);
  const nearby = shelterRefs()
    .sort((a, b) => distanceMeters(HOME, shelters[a.i].p) - distanceMeters(HOME, shelters[b.i].p))
    .slice(0, 4);
  const rows = (refs: Ref[]) => refs.map((ref) => <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpen} />);

  return (
    <section className="nearby-card" aria-label={copy.nearbyTitle}>
      <div className="nearby-head">
        <div className="nearby-copy">
          <h2>{copy.nearbyTitle}</h2>
          <div className="nearby-sub">{copy.nearbySub}</div>
        </div>
        <button
          className="nearby-toggle"
          id="nearbyToggle"
          type="button"
          aria-expanded={open}
          aria-label={open ? copy.hideNearby : copy.showNearby}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name="chevron" />
        </button>
      </div>
      {open && (
        <div className="nearby-body" id="nearbyBody">
          <div className="nearby-tabs" role="group">
            {copy.chips.map((label, index) => (
              <button
                key={label}
                className="ntab"
                type="button"
                aria-pressed={category === index}
                onClick={() => onSelectCategory(index)}
              >
                {label}
              </button>
            ))}
          </div>
          {list ? (
            <>
              <div className="sec">{copy.chips[category]}</div>
              <div className="list">{rows(list)}</div>
            </>
          ) : (
            <>
              <div className="sec">{copy.alerts}</div>
              <div className="list">{rows(alerts)}</div>
              <div className="sec">{copy.shelters}</div>
              <div className="list">{rows(nearby)}</div>
            </>
          )}
          {installAvailable && (
            <button className="act" id="install" type="button" onClick={onInstall}>
              <Icon name="download" />
              {copy.install}
            </button>
          )}
          <div className="note">{copy.demo}</div>
        </div>
      )}
    </section>
  );
}
