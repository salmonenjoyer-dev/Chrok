import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { VEHICLES } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

const VEHICLE_ICONS: IconName[] = ['moto', 'rickshaw', 'car'];

interface VehicleChipsProps {
  vehicle: number;
  hidden: boolean;
  onSelect: (vehicle: number) => void;
  /** Accepted while callers still pass it; the shelter action lives in the suggestions. */
  onShelter?: () => void;
}

/** Segmented Moto / Rickshaw / Car clearance selector. */
export function VehicleChips({ vehicle, hidden, onSelect }: VehicleChipsProps) {
  const { copy } = useView();
  return (
    <div className="chips" id="chips" role="group" aria-label={copy.vehicleType} hidden={hidden} data-tour="vehicles">
      {VEHICLES.map((option, index) => {
        const active = index === vehicle;
        return (
          <button
            key={option.key}
            type="button"
            className={`vchip${active ? ' active' : ''}`}
            aria-pressed={active}
            onClick={() => onSelect(index)}
          >
            <span className="vchip-in">
              <span className="vchip-name">
                <Icon name={VEHICLE_ICONS[index]} />
                {copy.vehicles[index]}
              </span>
              {active && <span className="vchip-sub">{copy.activeClearance(option.clearance)}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
