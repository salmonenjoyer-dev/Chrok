import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { copyFor } from '../../i18n';
import { getPreference } from '../../lib/platform/preferences';
import authCss from '../../styles/auth.css?inline';
import { Ambient } from './components/Ambient';
import { Brand } from './components/Brand';
import { GoogleDialog } from './components/GoogleDialog';
import { AuthCopyContext } from './copy';
import { ForgotScreen } from './screens/ForgotScreen';
import { LoginScreen } from './screens/LoginScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { ResetScreen } from './screens/ResetScreen';
import { VerifyScreen } from './screens/VerifyScreen';
import { useAuthScreen } from './useAuthScreen';
import { emailOK, phoneDigits } from './validation';

const DEFAULT_MASKS = { email: 'yo•••@example.com', phone: '+855 •• ••• 482' };

function maskEmail(email: string): string {
  const [name, domain] = email.trim().split('@');
  return `${name.slice(0, 2)}${'•'.repeat(Math.min(3, Math.max(1, name.length - 2)))}@${domain}`;
}

const FEATURE_ICONS = [
  <>
    <path d="M2 7c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
    <path d="M2 12c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
    <path d="M2 17c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
  </>,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>,
  <>
    <path d="M21 3 3 10.5l7.5 3 3 7.5z" />
    <path d="m10.5 13.5 4-4" />
  </>,
];

/** The sign-in, register, recovery and verification screens. */
export function LoginPage() {
  const lang = getPreference('lang', 'en') === 'km' ? 'km' : 'en';
  const copy = copyFor(lang).auth;
  const screen = useAuthScreen(copy.titles);
  const { isDark } = useTheme();
  const [googleOpen, setGoogleOpen] = useState(false);
  const [recoveryFlow, setRecoveryFlow] = useState(false);
  const [masks, setMasks] = useState(DEFAULT_MASKS);
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const toastId = useRef(0);

  useEffect(() => {
    document.documentElement.lang = lang;
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute('content');
    meta?.setAttribute('content', isDark ? '#111827' : '#f6f8fb');
    return () => {
      if (previous) meta?.setAttribute('content', previous);
    };
  }, [lang, isDark]);

  const notify = (message: string) => {
    const id = ++toastId.current;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  };

  const onRecovery = ({ email, phone }: { email: string; phone: string }) => {
    setRecoveryFlow(true);
    const digits = phoneDigits(phone);
    setMasks({
      email: emailOK(email) ? maskEmail(email) : DEFAULT_MASKS.email,
      phone: digits ? `+855 •• ••• ${digits.slice(-3).padStart(3, '•')}` : DEFAULT_MASKS.phone,
    });
  };

  return (
    <AuthCopyContext.Provider value={copy}>
      <style>{authCss}</style>
      <a className="skip-link" href="#authMain">
        {copy.skipToForm}
      </a>

      <main className="auth-root" id="authMain">
        <div className="auth-bg" aria-hidden="true">
          <Ambient />
          <div className="auth-tint" />
          <div className="auth-chip chip-warn">
            <svg className="chip-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 2 20h20z" />
              <path d="M12 10v4M12 17v.5" />
            </svg>
            <span>{copy.chips.warn}</span>
          </div>
          <div className="auth-chip chip-ok">
            <svg className="chip-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 12 5 5L20 6" />
            </svg>
            <span>{copy.chips.ok}</span>
          </div>
          <div className="auth-blob auth-blob-a" />
          <div className="auth-blob auth-blob-b" />
        </div>

        <div className="glass-card" id="authCard">
          <div className="auth-brand">
            <Brand />
            <p className="auth-tagline">{copy.tagline}</p>
            <span className="auth-demo">{copy.demoNotice}</span>
          </div>
          <div className="auth-rule" aria-hidden="true" />
          <LoginScreen active={screen === 'login'} />
          <RegisterScreen
            active={screen === 'register'}
            onGoogle={() => setGoogleOpen(true)}
            onLegal={(name) => notify(copy.register.legalToast(name))}
          />
          <ForgotScreen active={screen === 'forgot'} onRequested={onRecovery} />
          <VerifyScreen
            channel="email"
            active={screen === 'verify-email'}
            masked={masks.email}
            recoveryFlow={recoveryFlow}
            onResend={() => notify(copy.verify.toast)}
          />
          <VerifyScreen
            channel="phone"
            active={screen === 'verify-phone'}
            masked={masks.phone}
            recoveryFlow={recoveryFlow}
            onResend={() => notify(copy.verify.toast)}
          />
          <ResetScreen active={screen === 'reset'} />
        </div>

        <aside className="auth-features" aria-label={copy.featuresLabel}>
          {copy.features.map((label, index) => (
            <div className="auth-feature" key={label}>
              <span className="auth-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {FEATURE_ICONS[index]}
                </svg>
              </span>
              {label}
            </div>
          ))}
        </aside>
      </main>

      <div className="toast-region" id="toastRegion" aria-live="polite">
        {toasts.map((toast) => (
          <div className="toast" key={toast.id}>
            {toast.message}
          </div>
        ))}
      </div>
      <GoogleDialog open={googleOpen} onClose={() => setGoogleOpen(false)} />
    </AuthCopyContext.Provider>
  );
}
