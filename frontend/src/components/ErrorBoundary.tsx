import { Component, type ReactNode } from 'react';
import { getPreference } from '../lib/platform/preferences';

/* tokens.css lives in the lazy map chunk, so before that chunk loads these
   local values stand in when the var() fallbacks are used. */
const SHELL_CSS = `
.chk-status{
  --chk-bg:#f6f8fb; --chk-surface:#ffffff; --chk-ink:#0f1b33; --chk-mute:#4a5670;
  --chk-line:#dde4ef; --chk-brand:#0063fc; --chk-brand-on:#ffffff;
  position:fixed; inset:0; box-sizing:border-box; display:flex; align-items:center;
  justify-content:center; padding:12px; text-align:center; overflow:auto;
  background:var(--bg,var(--chk-bg)); color:var(--ink,var(--chk-ink));
  font-family:var(--font,"Inter","Kantumruy Pro",system-ui,sans-serif);
}
@media (min-width:768px){ .chk-status{ padding:16px; } }
@media (min-width:1280px){ .chk-status{ padding:20px; } }
@media (prefers-color-scheme:dark){
  .chk-status{
    --chk-bg:#111827; --chk-surface:#162033; --chk-ink:#eef3ff; --chk-mute:#a3b0c8;
    --chk-line:#26324a;
  }
}
:root[data-theme="light"] .chk-status{
  --chk-bg:#f6f8fb; --chk-surface:#ffffff; --chk-ink:#0f1b33; --chk-mute:#4a5670;
  --chk-line:#dde4ef;
}
:root[data-theme="dark"] .chk-status{
  --chk-bg:#111827; --chk-surface:#162033; --chk-ink:#eef3ff; --chk-mute:#a3b0c8;
  --chk-line:#26324a;
}
.chk-status-card{
  box-sizing:border-box; width:100%; max-width:360px; display:flex; flex-direction:column;
  align-items:center; gap:8px; padding:24px; border-radius:16px;
  background:var(--surface,var(--chk-surface)); border:1px solid var(--line,var(--chk-line));
  box-shadow:var(--glass-shadow,0 1px 2px rgba(15,27,51,.08),0 4px 14px rgba(15,27,51,.10));
}
.chk-status-card h1{
  margin:0; font-family:var(--f-d,"Space Grotesk","Inter","Kantumruy Pro",system-ui,sans-serif);
  font-size:20px; line-height:1.3; font-weight:600; color:var(--ink,var(--chk-ink));
}
.chk-status-card p{
  margin:0; font-size:15px; line-height:1.45; color:var(--mute,var(--chk-mute));
}
.chk-status-btn{
  margin-top:8px; min-height:44px; min-width:44px; padding:0 20px; border:0; border-radius:12px;
  font:inherit; font-size:15px; font-weight:600; cursor:pointer;
  background:var(--brand,var(--chk-brand)); color:var(--brand-on,var(--chk-brand-on));
}
.chk-status-btn:focus-visible{
  outline:3px solid var(--focus,#0063fc); outline-offset:2px;
}
.chk-loading{ display:flex; flex-direction:column; align-items:center; gap:8px; }
.chk-wordmark{
  font-family:var(--f-d,"Space Grotesk","Inter","Kantumruy Pro",system-ui,sans-serif);
  font-size:28px; line-height:1.1; font-weight:700; letter-spacing:-0.02em;
  color:var(--ink,var(--chk-ink));
}
.chk-loading-text{ font-size:15px; line-height:1.4; color:var(--mute,var(--chk-mute)); }
`;

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

/** Catches a failed map chunk and offers a full reload as the retry. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  private retry = () => {
    location.reload();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    const km = getPreference('lang', 'en') === 'km';
    return (
      <main className="chk-status" lang={km ? 'km' : 'en'}>
        <style>{SHELL_CSS}</style>
        <div className="chk-status-card" role="alert">
          <h1>{km ? 'មិនអាចផ្ទុកផែនទីបានទេ។' : "Couldn't load the map."}</h1>
          <p>{km ? 'សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។' : 'Check your connection and try again.'}</p>
          <button type="button" className="chk-status-btn" onClick={this.retry}>
            {km ? 'ព្យាយាមម្តងទៀត' : 'Try again'}
          </button>
        </div>
      </main>
    );
  }
}

/** Visible placeholder while the lazy map chunk is downloading. */
export function MapLoading() {
  const km = getPreference('lang', 'en') === 'km';
  return (
    <div className="chk-status" role="status" lang={km ? 'km' : 'en'}>
      <style>{SHELL_CSS}</style>
      <div className="chk-loading">
        <span className="chk-wordmark">Chrok</span>
        <span className="chk-loading-text">{km ? 'កំពុងផ្ទុកផែនទី…' : 'Loading map…'}</span>
      </div>
    </div>
  );
}
