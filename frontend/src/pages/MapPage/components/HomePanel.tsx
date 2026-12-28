import { memo } from 'react';
import { whenInLanguage } from '../../../i18n';
import { liveTitle, type LiveReports, type LiveSpot } from '../../../lib/liveReports';
import { REPLAY_MINUTES, type FloodSim } from '../../../lib/floodSim';
import type { FloodLevel } from '../../../lib/floodLevel';
import type { RainNow } from '../../../lib/rain';
import type { RainForecast } from '../../../lib/rainForecast';
import type { ReportedStreet, Reports } from '../../../lib/reportedStreets';
import { useView } from '../ViewContext';
import { RainSlider } from './RainSlider';
import { ReplayTime } from './ReplayTime';

interface HomePanelProps {
  floodLevel: FloodLevel;
  rain: RainNow;
  rainForecast: RainForecast;
  reportStatus: Reports['status'];
  /** Reported streets within 500 m, nearest first. Null when the position is not known. */
  nearby: ReportedStreet[] | null;
  liveStatus: LiveReports['status'];
  /** The nearest live rider report within 500 m. */
  liveNear?: LiveSpot;
  onWhereTo: () => void;
  /** The 3 July 2023 replay while it is on the map. */
  replay?: FloodSim;
  onToggleReplay: () => void;
  onReplayStep: (step: number) => void;
  onReplayRetry: () => void;
}

/** The home screen: flood reports near you, "Where to?", live rain, and the rain forecast. */
export const HomePanel = memo(function HomePanel({ floodLevel, rain, rainForecast, reportStatus, nearby, liveStatus, liveNear, onWhereTo, replay, onToggleReplay, onReplayStep, onReplayRetry }: HomePanelProps) {
  const { copy, lang } = useView();
  const nearest = nearby?.[0];
  const alert = floodLevel === 'watch' || floodLevel === 'warning';
  let reports;
  if (reportStatus !== 'ok') {
    reports = <p className="home-body">{reportStatus === 'failed' ? copy.reportsFailed : copy.reportsLoading}</p>;
  } else if (!nearby) {
    reports = <p className="home-body">{copy.nearNoGps}</p>;
  } else if (nearest) {
    reports = (
      <>
        <p className="home-body">
          <b>{copy.nearTitle(nearest.street, copy.depthWord[nearest.depth], whenInLanguage(lang, nearest.when))}</b>
        </p>
        {nearby.length > 1 && <p className="home-src">{copy.nearMore(nearby.length - 1)}</p>}
      </>
    );
  } else if (liveNear) {
    reports = null;
  } else {
    reports = (
      <>
        <p className="home-body">
          {/* "No reports" is only true when the live ones loaded too. */}
          <b>{liveStatus === 'ok' ? copy.nearNone : liveStatus === 'failed' ? copy.liveFailed : copy.reportsLoading}</b>
        </p>
        <p className="home-src">{copy.notDry}</p>
      </>
    );
  }
  return (
    <>
      <div className="home-head">
        {alert && (
          <div className="home-level" data-level={floodLevel} role="status">
            <p className="home-body">
              <b>{copy.floodLevel[floodLevel]}</b>
            </p>
            <p className="home-src">{copy.floodLevelNote}</p>
          </div>
        )}
        {liveNear && (
          <p className="home-body">
            <b>{liveTitle(copy, liveNear, Date.now())}</b>
          </p>
        )}
        {liveNear && <p className="home-src">{copy.liveNear} {liveNear.mixed && copy.liveMixed}</p>}
        {reports}
      </div>
      <button className="go home-go" type="button" onClick={onWhereTo}>
        {copy.whereTo}
      </button>
      {/* On a phone the panel opens down to here. Rain is under it: swipe up. */}
      <div className="home-replay">
        <button className="act" type="button" onClick={onToggleReplay}>
          {replay ? copy.replayHide : copy.replayShow}
        </button>
        {replay && (replay.status === 'failed' ? (
          <div role="alert">
            <b className="wl-line">{copy.simFailed}</b>{' '}
            <button type="button" className="legend-retry" onClick={onReplayRetry}>{copy.tryAgain}</button>
          </div>
        ) : (
          <>
            <p className="wl-when" role="status">{replay.replay ? copy.replayTitle(copy.simTime(REPLAY_MINUTES[replay.pick.step])) : copy.replayLoading}</p>
            <ReplayTime step={replay.pick.step} onStep={onReplayStep} />
            <p className="home-src">{copy.replayTap}</p>
          </>
        ))}
      </div>
      <div className="home-rain">
        {!alert && <p className="home-body">{copy.floodLevel[floodLevel]}</p>}
        {!alert && floodLevel !== 'loading' && <p className="home-src">{copy.floodLevelNote}</p>}
        <p className="home-body">
          {rain.status === 'ok' ? copy.rainLive(rain.mmPerHour) : rain.status === 'loading' ? copy.rainLoading : copy.rainNone}
        </p>
      </div>
      <RainSlider forecast={rainForecast} />
    </>
  );
});
