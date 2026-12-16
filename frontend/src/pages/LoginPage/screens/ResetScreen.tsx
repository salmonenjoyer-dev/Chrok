import { useState } from 'react';
import { authService } from '../../../services/authService';
import { useAuthCopy } from '../copy';
import { PasswordField } from '../components/Field';
import { PasswordStrength } from '../components/PasswordStrength';
import { StatusBanner, type Status } from '../components/StatusBanner';
import { PrimaryButton, ScreenHead, ScreenSection } from '../components/ScreenSection';
import { useDelayedSubmit, useForm } from '../useForm';
import { confirmCheck, passwordOK } from '../validation';

export function ResetScreen({ active }: { active: boolean }) {
  const copy = useAuthCopy();
  const [status, setStatus] = useState<Status | null>(null);
  const { loading, run } = useDelayedSubmit();
  const form = useForm(
    { password: '', confirm: '' },
    (values) => ({
      password: { error: passwordOK(values.password) ? '' : copy.messages.strongPassword },
      confirm: confirmCheck(values.confirm, values.password, copy.messages.mismatch, copy.messages.match),
    }),
    ['confirm'],
  );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = form.validate();
    if (invalid) {
      document.getElementById(invalid === 'password' ? 'resetPassword' : 'resetConfirm')?.focus();
      return;
    }
    run(async () => {
      const result = await authService.resetPassword({ secret: form.values.password });
      setStatus(
        result.ok
          ? { kind: 'success', content: <strong>{copy.reset.success}</strong> }
          : {
              kind: 'error',
              content: (
                <>
                  <strong>{copy.reset.errorStrong}</strong>
                  <br />
                  {copy.reset.errorSub}
                </>
              ),
            },
      );
    });
  };

  return (
    <ScreenSection name="reset" titleId="resetTitle" active={active}>
      <ScreenHead titleId="resetTitle" kicker={copy.reset.kicker} title={copy.reset.title} icon="✦">
        <p>{copy.reset.subtitle}</p>
      </ScreenHead>
      <form id="resetForm" noValidate onSubmit={submit}>
        <div className="prototype-note">
          <i>i</i>
          <span>{copy.reset.note}</span>
        </div>
        <PasswordField id="resetPassword" label={copy.reset.newPassword} autoComplete="new-password" placeholder={copy.reset.passwordPlaceholder} value={form.values.password} message={form.messages.password} onChange={(v) => form.set('password', v)} />
        <PasswordStrength value={form.values.password} />
        <PasswordField id="resetConfirm" label={copy.reset.confirm} autoComplete="new-password" placeholder={copy.reset.confirmPlaceholder} value={form.values.confirm} message={form.messages.confirm} onChange={(v) => form.set('confirm', v)} />
        <StatusBanner id="resetStatus" status={status} />
        <PrimaryButton label={copy.reset.submit} loading={loading} />
        <p className="switch-copy">
          <a href="#login">{copy.reset.back}</a>
        </p>
      </form>
    </ScreenSection>
  );
}
