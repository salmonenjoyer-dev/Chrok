import { useState } from 'react';
import { authService } from '../../../services/authService';
import { useAuthCopy } from '../copy';
import { Field, PhoneField } from '../components/Field';
import { Segment } from '../components/Segment';
import { StatusBanner, type Status } from '../components/StatusBanner';
import { PrimaryButton, ScreenHead, ScreenSection } from '../components/ScreenSection';
import { useDelayedSubmit, useForm } from '../useForm';
import { emailOK, phoneOK } from '../validation';

type Method = 'email' | 'phone';

interface ForgotScreenProps {
  active: boolean;
  /** Called with the typed email and phone so the verify screens can show masked copies. */
  onRequested: (target: { email: string; phone: string }) => void;
}

export function ForgotScreen({ active, onRequested }: ForgotScreenProps) {
  const copy = useAuthCopy();
  const methods: { value: Method; label: string }[] = [
    { value: 'email', label: copy.forgot.emailOption },
    { value: 'phone', label: copy.forgot.phoneOption },
  ];
  const [method, setMethod] = useState<Method>('email');
  const [status, setStatus] = useState<Status | null>(null);
  const { loading, run } = useDelayedSubmit();
  const form = useForm({ email: '', phone: '' }, (values) =>
    method === 'email'
      ? { email: { error: emailOK(values.email) ? '' : copy.messages.email } }
      : { phone: { error: phoneOK(values.phone) ? '' : copy.messages.phone } },
  );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = form.validate();
    if (invalid) {
      document.getElementById(invalid === 'email' ? 'recoveryEmail' : 'recoveryPhone')?.focus();
      return;
    }
    onRequested({ email: form.values.email, phone: form.values.phone });
    const target = method === 'email' ? form.values.email : form.values.phone;
    run(async () => {
      const result = await authService.requestRecovery({ method, target });
      setStatus(
        result.ok
          ? { kind: 'success', content: <strong>{copy.forgot.successStrong}</strong> }
          : {
              kind: 'error',
              content: (
                <>
                  <strong>{copy.forgot.errorStrong}</strong>
                  <br />
                  {copy.forgot.errorSub}
                  <div className="status-actions">
                    <a href={`#verify-${method}`}>{copy.forgot.preview}</a>
                  </div>
                </>
              ),
            },
      );
    });
  };

  return (
    <ScreenSection name="forgot" titleId="forgotTitle" active={active}>
      <ScreenHead titleId="forgotTitle" kicker={copy.forgot.kicker} title={copy.forgot.title} icon="↗">
        <p>{copy.forgot.subtitle}</p>
      </ScreenHead>
      <form id="forgotForm" noValidate onSubmit={submit}>
        <Segment value={method} label={copy.forgot.methodLabel} options={methods} onChange={setMethod} />
        {method === 'email' ? (
          <Field id="recoveryEmail" name="email" label={copy.forgot.registeredEmail} type="email" autoComplete="email" placeholder={copy.forgot.emailPlaceholder} value={form.values.email} message={form.messages.email} onChange={(v) => form.set('email', v)} />
        ) : (
          <PhoneField codeId="recoveryCode" id="recoveryPhone" name="phone" label={copy.forgot.registeredPhone} placeholder={copy.forgot.phonePlaceholder} value={form.values.phone} message={form.messages.phone} onChange={(v) => form.set('phone', v)} />
        )}
        <StatusBanner id="forgotStatus" status={status} />
        <PrimaryButton label={copy.forgot.submit} loading={loading} />
        <p className="switch-copy">
          <a href="#login">{copy.forgot.back}</a>
        </p>
      </form>
    </ScreenSection>
  );
}
