import { useState, type HTMLInputTypeAttribute, type InputHTMLAttributes, type ReactNode } from 'react';
import { useAuthCopy } from '../copy';
import type { FieldMessage } from '../useForm';

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  message?: FieldMessage;
  type?: HTMLInputTypeAttribute;
  icon?: ReactNode;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  name?: string;
  children?: ReactNode;
  className?: string;
}

export function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function EyeIcon({ shown }: { shown: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {shown && <path d="m3 3 18 18" />}
    </svg>
  );
}

/** A labelled input with its validation message, matching the prototype markup. */
export function Field({ id, label, value, onChange, message, type = 'text', icon, className = '', children, ...input }: FieldProps) {
  const invalid = Boolean(message?.error);
  const valid = Boolean(message?.checked) && !invalid && Boolean(value);
  const classes = `field${className ? ` ${className}` : ''}${invalid ? ' invalid' : ''}${valid ? ' valid' : ''}`;
  return (
    <div className={classes}>
      <label htmlFor={id}>{label}</label>
      {icon && (
        <span className="field-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <input
        id={id}
        type={type}
        value={value}
        aria-invalid={invalid}
        aria-describedby={`${id}Msg`}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      {children}
      <span className="field-message" id={`${id}Msg`}>
        {message?.error || message?.hint}
      </span>
    </div>
  );
}

/** Password input with the show/hide toggle. */
export function PasswordField(props: Omit<FieldProps, 'type' | 'children' | 'className'>) {
  const copy = useAuthCopy();
  const [shown, setShown] = useState(false);
  return (
    <Field {...props} icon={<LockIcon />} type={shown ? 'text' : 'password'} className="password-field">
      <button
        className={`visibility${shown ? ' on' : ''}`}
        type="button"
        aria-label={shown ? copy.login.hidePassword : copy.login.showPassword}
        onClick={() => setShown((value) => !value)}
      >
        <EyeIcon shown={shown} />
      </button>
    </Field>
  );
}

/** Country-code select paired with a phone input. */
export function PhoneField({ codeId, ...field }: Omit<FieldProps, 'type' | 'children' | 'className'> & { codeId: string }) {
  const copy = useAuthCopy();
  return (
    <div className="phone-wrap">
      <div className="field code-field">
        <label htmlFor={codeId}>{copy.phoneCodeLabel}</label>
        <select id={codeId} aria-label={copy.countryCodeLabel}>
          <option>+855</option>
        </select>
      </div>
      <Field {...field} type="tel" inputMode="tel" />
    </div>
  );
}
