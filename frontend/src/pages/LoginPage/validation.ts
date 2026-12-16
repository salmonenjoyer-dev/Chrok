export const emailOK = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
export const phoneDigits = (value: string) => value.replace(/[^\d]/g, '').replace(/^0/, '');
export const phoneOK = (value: string) => /^\d{8,10}$/.test(phoneDigits(value));
export const identifierOK = (value: string) => emailOK(value) || phoneOK(value);

export const PASSWORD_RULES = [
  { id: 'length', test: (value: string) => value.length >= 8 },
  { id: 'upper', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'lower', test: (value: string) => /[a-z]/.test(value) },
  { id: 'number', test: (value: string) => /\d/.test(value) },
  { id: 'symbol', test: (value: string) => /[!@#$%^&*]/.test(value) },
] as const;

export const passwordOK = (value: string) => PASSWORD_RULES.every((rule) => rule.test(value));

export type StrengthLevel = '' | 'weak' | 'medium' | 'strong';

export function strengthOf(value: string): StrengthLevel {
  if (!value) return '';
  const met = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  return met <= 2 ? 'weak' : met <= 4 ? 'medium' : 'strong';
}

/** Result of checking one field: an error, or an optional positive hint. */
export interface Check {
  error: string;
  hint?: string;
}

export function confirmCheck(confirm: string, password: string, mismatch: string, match: string): Check {
  const same = Boolean(confirm) && confirm === password;
  return { error: same ? '' : mismatch, hint: same ? match : '' };
}
