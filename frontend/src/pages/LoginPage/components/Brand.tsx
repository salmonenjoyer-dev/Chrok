import logoWordmark from '../../../assets/logo-wordmark.png';
import logoWordmarkNight from '../../../assets/logo-wordmark-night.png';

/** The CHROK wordmark; the blue lockup swaps to its lighter night variant. */
export function Brand() {
  return (
    <span className="auth-brand-logo">
      <img className="auth-logo logo-day" src={logoWordmark} alt="CHROK" width="105" height="52" />
      <img className="auth-logo logo-night" src={logoWordmarkNight} alt="CHROK" width="105" height="52" />
    </span>
  );
}
