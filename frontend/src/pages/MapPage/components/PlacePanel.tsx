import { memo, useMemo, type CSSProperties } from 'react';
import { Icon } from '../../../components/Icon';
import { replayDepthAt } from '../../../lib/floodReplay';
import { REPLAY_MINUTES, type FloodSim } from '../../../lib/floodSim';
import { placeLabelIcon, type PlaceLabel } from '../../../lib/placeLabels';
import type { LatLng, Place, PlaceRecord, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';
import { marksReached, waterlineSentence } from '../waterline';
import { VehicleWaterGauge } from './VehicleWaterGauge';

interface PlacePanelProps {
  target: Ref;
  saved: Record<string, boolean>;
  starting?: boolean;
  onDirections: () => void;
  onStart: () => void;
  onSave: () => void;
  onShare: () => void;
  label?: PlaceLabel;
  onLabel: (record: PlaceRecord) => void;
  onReminder: (record: PlaceRecord) => void;
  reminderLabel?: string;
  reminderDisabled?: boolean;
  /** The simulation while its 3 July 2023 replay is on. */
  replay?: FloodSim;
  onShowReplay: () => void;
  onStep: (step: number) => void;
  onRetry: () => void;
  onSelectMode: (mode: number) => void;
}

type PlaceReplayProps = Pick<PlacePanelProps, 'onStep' | 'onRetry' | 'onSelectMode'> & { sim: FloodSim; at: LatLng };

/** How deep the replay has the water here, against the rider's vehicle. */
function PlaceReplay({ sim, at, onStep, onRetry, onSelectMode }: PlaceReplayProps) {
  const { copy, mode } = useView();
  const { step } = sim.pick;
  const time = copy.simTime(REPLAY_MINUTES[step]);
  const depth = useMemo(() => (sim.replay ? replayDepthAt(sim.replay, at, step) : null), [sim.replay, at, step]);
  return (
    <section className="wl">
      <h2 className="wl-when">{copy.replayTitle(time)}</h2>
      {!sim.replay ? (
        sim.status === 'failed' ? (
          <div role="alert">
            <b className="wl-line">{copy.simFailed}</b>
            <button type="button" className="legend-retry" onClick={onRetry}>{copy.tryAgain}</button>
          </div>
        ) : (
          <p className="wl-line" role="status">{copy.replayLoading}</p>
        )
      ) : depth === null ? (
        <p className="wl-line">{copy.replayNoStreet}</p>
      ) : (
        <>
          <b className="wl-depth" data-reached={marksReached(depth, mode)}>{copy.depthCm(depth)}</b>
          <p className="wl-line">{waterlineSentence(copy, depth, mode)}</p>
          <VehicleWaterGauge depthCm={depth} onSelectMode={onSelectMode} />
          <div className="sim-time">
            <input
              type="range"
              className="glass-range"
              min={0}
              max={REPLAY_MINUTES.length - 1}
              step={1}
              value={step}
              aria-label={copy.simSlider}
              aria-valuetext={time}
              style={{ '--fill': `${(step / (REPLAY_MINUTES.length - 1)) * 100}%` } as CSSProperties}
              onChange={(event) => onStep(Number(event.target.value))}
            />
          </div>
          <p className="wl-when">{copy.replayNote}</p>
        </>
      )}
    </section>
  );
}

/** Place detail: title and actions. */
export const PlacePanel = memo(function PlacePanel({ target, saved, starting, onDirections, onStart, onSave, onShare, label, onLabel, onReminder, reminderLabel, reminderDisabled, replay, onShowReplay, onStep, onRetry, onSelectMode }: PlacePanelProps) {
  const view = useView();
  const { copy } = view;
  const record = view.resolve(target);
  const kind = target.kind;
  const subtitle =
    kind === 'h' ? `${copy.type[(record as Shelter).ty]}, ${copy.open}` : (record as Place).sub || (target.i < 0 ? copy.pinSub : copy.type.p);
  const isSaved = Boolean(saved[kind + target.i]);
  const labelIcon = label ? placeLabelIcon(label.type) : 'pin';

  return (
    <>
      <div>
        <h1 className="h1">{view.nameOf(record)}</h1>
        <div className="sub">
          {subtitle}, {view.distance(record)} {copy.away}
        </div>
      </div>
      <div className="acts">
        <button className="act pri" id="pDir" onClick={onDirections}>
          {copy.dir}
        </button>
        <button className={`act${starting ? ' is-loading' : ''}`} id="pStart" disabled={starting} onClick={onStart}>
          {starting ? <span className="btn-spin dark" aria-hidden="true" /> : null}
          {starting ? copy.calculating : copy.start}
        </button>
        <button
          className={`act act-ico${isSaved ? ' on' : ''}`}
          id="pSave"
          aria-label={isSaved ? copy.saved : copy.save}
          aria-pressed={isSaved}
          title={isSaved ? copy.saved : copy.save}
          onClick={onSave}
        >
          <Icon name="star" style={isSaved ? { fill: 'currentColor' } : undefined} />
        </button>
        <button
          className="act act-ico"
          id="pShare"
          aria-label={copy.share}
          title={copy.share}
          onClick={onShare}
        >
          <Icon name="share" />
        </button>
      </div>
      <div className="place-extra-actions">
        <button type="button" className="act" onClick={() => onLabel(record)}>
          {labelIcon && <Icon name={labelIcon} />} {label ? copy.placeLabelEdit : copy.placeLabel}
        </button>
        <button type="button" className="act" disabled={reminderDisabled} onClick={() => onReminder(record)}>
          <Icon name="clock" /> {reminderLabel || copy.placeReminder}
        </button>
      </div>
      {replay ? (
        <PlaceReplay sim={replay} at={record.p} onStep={onStep} onRetry={onRetry} onSelectMode={onSelectMode} />
      ) : (
        <button type="button" className="act" onClick={onShowReplay}>
          {copy.replaySee}
        </button>
      )}
    </>
  );
});
