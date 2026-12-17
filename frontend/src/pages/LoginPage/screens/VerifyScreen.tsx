import { useEffect, useRef, useState } from 'react';
import { useAuthCopy } from '../copy';
import { OtpInput } from '../components/OtpInput';
import { StatusBanner, type Status } from '../components/StatusBanner';
import { PrimaryButton, ScreenHead, ScreenSection } from '../components/ScreenSection';

const RESEND_SECONDS = 30;

interface VerifyScreenProps {
  channel: 'email' | 'phone';
  active: boolean;
  /** Masked destination shown in the intro, such as yo•••@example.com. */
  masked: string;
  recoveryFlow: boolean;
  onResend: () => void;
}

/** Six-digit code entry with a 30-second resend timer. No code is ever checked. */
export function VerifyScreen({ channel, active, masked, recoveryFlow, onResend }: VerifyScreenProps) {
  const copy = useAuthCopy();
  const text = copy.verify[channel];
  const isEmail = channel === 'email';
  const name = isEmail ? 'verify-email' : 'verify-phone';
  const titleId = isEmail ? 'verifyEmailTitle' : 'verifyPhoneTitle';
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [counting, setCounting] = useState(false);
  const firstInput = useRef<HTMLDivElement>(null);
  const wasActive = useRef(false);

  /* Entering a verification screen starts a fresh countdown. Reaching zero
     leaves Resend enabled until the user presses it or starts a new visit. */
  useEffect(() => {
    if (active && !wasActive.current) {
      setSeconds(RESEND_SECONDS);
      setCounting(true);
    } else if (!active && wasActive.current) {
      setCounting(false);
    }
    wasActive.current = active;
  }, [active]);

  useEffect(() => {
    if (!counting) return undefined;
    const timer = setInterval(() => {
      setSeconds((value) => {
        if (value <= 1) {
          clearInterval(timer);
          setCounting(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [counting]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (digits.join('').length !== 6) {
      setStatus(null);
      setMessage(copy.verify.message);
      firstInput.current?.querySelector('input')?.focus();
      return;
    }
    setMessage('');
    setStatus({
      kind: 'success',
      content: (
        <>
          <strong>{copy.verify.successStrong}</strong>
          <br />
          {copy.verify.successSub}
          {recoveryFlow && (
            <div className="status-actions">
              <a href="#reset">{copy.verify.previewReset}</a>
            </div>
          )}
        </>
      ),
    });
  };

  const resend = () => {
    onResend();
    setSeconds(RESEND_SECONDS);
    setCounting(true);
  };

  return (
    <ScreenSection name={name} titleId={titleId} active={active}>
      <ScreenHead titleId={titleId} kicker={text.kicker} title={text.title} icon={text.icon} className="centered">
        <p>
          {text.lead} <strong>{masked}</strong>.
        </p>
      </ScreenHead>
      <form className="verify-form" noValidate onSubmit={submit}>
        <div className="prototype-note">
          <i>i</i>
          <span>{text.note}</span>
        </div>
        <div ref={firstInput}>
          <OtpInput label={text.group} digits={digits} onChange={setDigits} />
        </div>
        <span className="field-message standalone otp-message">{message}</span>
        <div className="resend">
          {copy.verify.didntReceive}
          <button type="button" disabled={seconds > 0} onClick={resend}>
            {seconds > 0 ? copy.verify.resendIn(seconds) : copy.verify.resend}
          </button>
        </div>
        <StatusBanner className="verify-status" status={status} />
        <PrimaryButton label={text.submit} />
        <p className="switch-copy">
          <a href="#register">{text.other}</a>
        </p>
      </form>
    </ScreenSection>
  );
}
