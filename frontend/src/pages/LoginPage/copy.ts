import { createContext, useContext } from 'react';
import type { Copy } from '../../i18n';

export type AuthCopy = Copy['auth'];

export const AuthCopyContext = createContext<AuthCopy | null>(null);

export function useAuthCopy(): AuthCopy {
  const copy = useContext(AuthCopyContext);
  if (!copy) throw new Error('useAuthCopy must be used inside <AuthCopyContext.Provider>');
  return copy;
}

/** Small copy fixes kept here until the shared catalogue is updated. */
export function authCopyFor(lang: 'en' | 'km', source: AuthCopy): AuthCopy {
  if (lang !== 'en') return source;
  return {
    ...source,
    register: {
      ...source.register,
      kicker: 'New Chrok ID',
      title: 'Create your account',
      submit: 'Create account',
      legalToast: (name: string) => `The ${name} page is not connected in this prototype.`,
    },
    forgot: {
      ...source.forgot,
      kicker: 'Account recovery',
      title: 'Forgot your password?',
      emailOption: 'Email address',
      phoneOption: 'Phone number',
      submit: 'Send verification code',
      back: '← Return to sign in',
    },
    verify: {
      ...source.verify,
      email: {
        ...source.verify.email,
        kicker: 'Email verification',
        title: 'Check your inbox',
        submit: 'Verify email',
      },
      phone: {
        ...source.verify.phone,
        kicker: 'Phone verification',
        title: 'Enter your OTP',
        submit: 'Verify phone',
      },
    },
    reset: {
      ...source.reset,
      kicker: 'Password recovery',
      title: 'Set a new password',
      submit: 'Reset password',
      back: '← Return to sign in',
    },
    google: {
      ...source.google,
      kicker: 'Secure connection',
      required: 'Integration required',
    },
  };
}
