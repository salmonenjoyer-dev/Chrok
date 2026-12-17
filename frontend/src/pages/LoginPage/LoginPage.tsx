import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { copyFor } from '../../i18n';
import { getPreference } from '../../lib/platform/preferences';
import authCss from '../../styles/auth.css?inline';
import { Brand } from './components/Brand';
import { HeroBanner } from './components/HeroBanner';
import { GoogleDialog } from './components/GoogleDialog';
import { AuthCopyContext, authCopyFor } from './copy';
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

/** The sign-in, register, recovery and verification screens. */
export function LoginPage() {
  const lang = getPreference('lang', 'en') === 'km' ? 'km' : 'en';
  const pageCopy = copyFor(lang);
  const copy = authCopyFor(lang, pageCopy.auth);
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

  useEffect(() => {
    window.scrollTo(0, 0);
    const card = document.getElementById('authCard');
    if (card) card.scrollTop = 0;
  }, [screen]);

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
      <a
        className="skip-link"
        href="#authMain"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('authMain')?.focus();
        }}
      >
        {copy.skipToForm}
      </a>

      <main className="auth-root" id="authMain" tabIndex={-1}>
        <HeroBanner headline={pageCopy.heroHeadline} clearance={pageCopy.heroClearance(12)} water={pageCopy.heroWater(7)} rain={pageCopy.rainShort} />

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
