import logoWordmark from '../../../assets/logo-wordmark.svg?raw';

/** The CHROK wordmark, drawn in the theme's logo colour. */
export function Brand() {
  return <span className="auth-brand-logo auth-logo" role="img" aria-label="CHROK" dangerouslySetInnerHTML={{ __html: logoWordmark }} />;
}
