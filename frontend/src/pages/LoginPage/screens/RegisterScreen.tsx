import { useState } from 'react';
import { authService } from '../../../services/authService';
import { useAuthCopy } from '../copy';
import { Field, PasswordField, PhoneField } from '../components/Field';
import { PasswordStrength } from '../components/PasswordStrength';
import { StatusBanner, type Status } from '../components/StatusBanner';
import { GoogleButton, PrimaryButton, ScreenHead, ScreenSection } from '../components/ScreenSection';
import { useDelayedSubmit, useForm } from '../useForm';
import { confirmCheck, emailOK, passwordOK, phoneOK } from '../validation';

const FIELD_IDS = {
  fullName: 'fullName',
  username: 'username',
  email: 'registerEmail',
  phone: 'registerPhone',
  password: 'registerPassword',
  confirm: 'confirmPassword',
} as const;

interface RegisterScreenProps {
  active: boolean;
  onGoogle: () => void;
  onLegal: (document: string) => void;
}

export function RegisterScreen({ active, onGoogle, onLegal }: RegisterScreenProps) {
  const copy = useAuthCopy();
  const [terms, setTerms] = useState(false);
  const [termsMessage, setTermsMessage] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const { loading, run } = useDelayedSubmit();
  const form = useForm(
    { fullName: '', username: '', email: '', phone: '', password: '', confirm: '' },
    (values) => ({
      fullName: { error: values.fullName.trim().length >= 2 ? '' : copy.messages.fullName },
      username: { error: /^[A-Za-z0-9_]{3,24}$/.test(values.username) ? '' : copy.messages.username },
      email: { error: emailOK(values.email) ? '' : copy.messages.email },
      phone: { error: phoneOK(values.phone) ? '' : copy.messages.phone },
      password: { error: passwordOK(values.password) ? '' : copy.messages.strongPassword },
      confirm: confirmCheck(values.confirm, values.password, copy.messages.mismatch, copy.messages.match),
    }),
    ['confirm'],
  );

  const termsLabel = `${copy.register.agree}${copy.register.termsLink}${copy.register.and}${copy.register.privacy}${copy.register.period}`;

  const onTermsChange = (checked: boolean) => {
    setTerms(checked);
    if (termsMessage) setTermsMessage(checked ? '' : copy.messages.terms);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = form.validate();
    setTermsMessage(terms ? '' : copy.messages.terms);
    if (invalid || !terms) {
      if (invalid) document.getElementById(FIELD_IDS[invalid])?.focus();
      else document.getElementById('terms')?.focus();
      return;
    }
    run(async () => {
      const result = await authService.register({ email: form.values.email, phone: form.values.phone });
      setStatus(
        result.ok
          ? { kind: 'success', content: <strong>{copy.register.success}</strong> }
          : {
              kind: 'error',
              content: (
                <>
                  <strong>{copy.register.backendStrong}</strong>
                  <br />
                  {copy.register.backendSub}
                  <div className="status-actions">
                    <a href="#verify-email">{copy.register.previewEmail}</a>
                    <a href="#verify-phone">{copy.register.previewPhone}</a>
                  </div>
                </>
              ),
            },
      );
    });
  };

  return (
    <ScreenSection name="register" titleId="registerTitle" active={active}>
      <ScreenHead titleId="registerTitle" kicker={copy.register.kicker} title={copy.register.title}>
        <p>{copy.register.subtitle}</p>
      </ScreenHead>
      <form id="registerForm" noValidate onSubmit={submit}>
        <div className="field-grid">
          <Field id="fullName" name="fullName" label={copy.register.fullName} autoComplete="name" placeholder={copy.register.fullNamePlaceholder} value={form.values.fullName} message={form.messages.fullName} onChange={(v) => form.set('fullName', v)} />
          <Field id="username" name="username" label={copy.register.username} autoComplete="username" placeholder={copy.register.usernamePlaceholder} value={form.values.username} message={form.messages.username} onChange={(v) => form.set('username', v)} />
        </div>
        <Field id="registerEmail" name="email" label={copy.register.email} type="email" autoComplete="email" placeholder={copy.register.emailPlaceholder} value={form.values.email} message={form.messages.email} onChange={(v) => form.set('email', v)} />
        <PhoneField codeId="registerCode" id="registerPhone" name="phone" label={copy.register.phone} autoComplete="tel-national" placeholder={copy.register.phonePlaceholder} value={form.values.phone} message={form.messages.phone} onChange={(v) => form.set('phone', v)} />
        <PasswordField id="registerPassword" name="password" label={copy.register.password} autoComplete="new-password" placeholder={copy.register.passwordPlaceholder} value={form.values.password} message={form.messages.password} onChange={(v) => form.set('password', v)} />
        <PasswordStrength value={form.values.password} />
        <PasswordField id="confirmPassword" name="confirm" label={copy.register.confirm} autoComplete="new-password" placeholder={copy.register.confirmPlaceholder} value={form.values.confirm} message={form.messages.confirm} onChange={(v) => form.set('confirm', v)} />
        <div className="legal-row">
          <label className="check">
            <input id="terms" type="checkbox" checked={terms} aria-label={termsLabel} onChange={(event) => onTermsChange(event.target.checked)} />
            <span aria-hidden="true" />
          </label>
          <p className="legal-text">
            <span>{copy.register.agree}</span>
            <button type="button" className="inline-link" onClick={() => onLegal(copy.register.termsLink)}>
              {copy.register.termsLink}
            </button>
            <span>{copy.register.and}</span>
            <span className="nowrap">
              <button type="button" className="inline-link" onClick={() => onLegal(copy.register.privacy)}>
                {copy.register.privacy}
              </button>
              {copy.register.period}
            </span>
          </p>
        </div>
        <span className="field-message standalone" id="termsMsg">
          {termsMessage}
        </span>
        <StatusBanner id="registerStatus" status={status} />
        <PrimaryButton label={copy.register.submit} loading={loading} />
        <GoogleButton onClick={onGoogle} />
        <p className="switch-copy">
          {copy.register.haveAccount}
          <a href="#login">{copy.register.signIn}</a>
        </p>
      </form>
    </ScreenSection>
  );
}
