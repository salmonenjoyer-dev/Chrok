import logoWordmark from '../../../assets/logo-wordmark.png';
import logoWordmarkNight from '../../../assets/logo-wordmark-night.png';

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 52 52">
        <path d="M9 22 26 10l17 12" />
        <path d="M26 11v29" />
        <path d="M26 40c0 6-10 6-10 0" />
      </svg>
    </span>
  );
}

export function Brand({ titleId }: { titleId?: string }) {
  return (
    <a className="brand" href="#login" aria-label="Chrok sign in">
      <span className="brand-mark" aria-hidden="true">
        <img className="brand-logo brand-logo-day" src={logoWordmark} alt="" width="105" height="52" />
        <img className="brand-logo brand-logo-night" src={logoWordmarkNight} alt="" width="105" height="52" />
      </span>
      <span className="brand-text">
        <b id={titleId}>CHROK</b>
        <small>ច្រក</small>
      </span>
    </a>
  );
}
