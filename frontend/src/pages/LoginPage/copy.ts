import { createContext, useContext } from 'react';
import type { Copy } from '../../i18n';

export type AuthCopy = Copy['auth'];

export const AuthCopyContext = createContext<AuthCopy | null>(null);

export function useAuthCopy(): AuthCopy {
  const copy = useContext(AuthCopyContext);
  if (!copy) throw new Error('useAuthCopy must be used inside <AuthCopyContext.Provider>');
  return copy;
}

