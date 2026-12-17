import { useState } from 'react';
import { authService } from '../../../services/authService';
import { useAuthCopy } from '../copy';
import { EyeIcon, LockIcon, MailIcon } from '../components/Field';
import { ScreenSection } from '../components/ScreenSection';
import { StatusBanner, type Status } from '../components/StatusBanner';
import { useDelayedSubmit, useForm } from '../useForm';
import { emailOK, identifierOK } from '../validation';

interface LoginScreenProps {
  active: boolean;
}

export function LoginScreen({ active }: LoginScreenProps) {
  const copy = useAuthCopy();
  const [status, setStatus] = useState<Status | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const { loading, run } = useDelayedSubmit();
  const form = useForm({ email: '', password: '' }, (values) => ({
    email: { error: identifierOK(values.email) ? '' : copy.messages.identifier },
    password: { error: values.password ? '' : copy.messages.password },
  }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = form.validate();
    if (invalid) {
      document.getElementById(`login${invalid[0].toUpperCase()}${invalid.slice(1)}`)?.focus();
      return;
    }
    /* One field accepts either an email address or a phone number. */
    const credentials = {
      method: emailOK(form.values.email) ? ('email' as const) : ('phone' as const),
      identifier: form.values.email,
      secret: form.values.password,
    };
    /* The password is cleared from the form immediately and never kept. */
    form.clear('password');
    run(async () => {
      const result = await authService.signIn(credentials);
      if (result.ok && result.session) {
        setStatus({
          kind: 'success',
          content: (
            <>
              <strong>{copy.login.successStrong}</strong>
              <br />
              {copy.login.successSub}
            </>
          ),
        });
        const { session } = result;
        setTimeout(() => authService.startSession(session), 450);
      } else {
        setStatus({
          kind: 'error',
          content: (
            <>
              <strong>{copy.login.failStrong}</strong>
              <br />
              {copy.login.failSub}
            </>
          ),
        });
      }
    });
  };

  const backToMap = () => {
    history.replaceState(null, '', location.pathname + location.search);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  const focusControl = (event: React.MouseEvent<HTMLSpanElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    event.currentTarget.querySelector('input')?.focus();
  };

  const identifierError = form.messages.email?.error ?? '';
  const passwordError = form.messages.password?.error ?? '';

  return (
    <ScreenSection name="login" titleId="loginTitle" active={active}>
      <div className="auth-head">
        <h1 id="loginTitle" tabIndex={-1}>
          {copy.login.title}
        </h1>
        <p>{copy.login.subtitle}</p>
      </div>
      <form id="loginForm" noValidate onSubmit={submit}>
        <div className={`auth-field${identifierError ? ' invalid' : ''}`}>
          <label className="auth-label" htmlFor="loginEmail">
            {copy.login.emailOrPhone}
          </label>
          <span className="auth-control" onClick={focusControl}>
            <MailIcon />
            <input
              id="loginEmail"
              name="email"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={copy.login.emailPlaceholder}
              value={form.values.email}
              aria-invalid={Boolean(identifierError)}
              aria-describedby="loginEmailMsg"
              onChange={(event) => form.set('email', event.target.value)}
            />
          </span>
          <span className="auth-msg" id="loginEmailMsg">
            {identifierError}
          </span>
        </div>
        <div className={`auth-field${passwordError ? ' invalid' : ''}`}>
          <label className="auth-label" htmlFor="loginPassword">
            {copy.login.password}
          </label>
          <span className="auth-control" onClick={focusControl}>
            <LockIcon />
            <input
              id="loginPassword"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder={copy.login.passwordPlaceholder}
              value={form.values.password}
              aria-invalid={Boolean(passwordError)}
              aria-describedby="loginPasswordMsg"
              onChange={(event) => form.set('password', event.target.value)}
            />
            <button
              className={`auth-eye${showPassword ? ' on' : ''}`}
              type="button"
              aria-label={showPassword ? copy.login.hidePassword : copy.login.showPassword}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((value) => !value)}
            >
              <EyeIcon shown={showPassword} />
            </button>
          </span>
          <span className="auth-msg" id="loginPasswordMsg">
            {passwordError}
          </span>
        </div>
        <div className="auth-forgot">
          <a href="#forgot">{copy.login.forgot}</a>
        </div>
        <StatusBanner id="loginStatus" status={status} />
        <button className={`auth-primary${loading ? ' loading' : ''}`} type="submit" disabled={loading}>
          {copy.login.submit}
        </button>
        <div className="auth-divider">
          <span className="line" />
          <span>{copy.login.or}</span>
          <span className="line" />
        </div>
        <button className="auth-guest" type="button" onClick={backToMap}>
          {copy.login.backToMap}
        </button>
        <p className="auth-switch">
          {copy.login.newTo}
          <a href="#register">{copy.login.createAccount}</a>
        </p>
      </form>
    </ScreenSection>
  );
}
