import { useAuthCopy } from '../copy';
import { PASSWORD_RULES, strengthOf } from '../validation';

/** Strength meter and the five-rule checklist for a password. */
export function PasswordStrength({ value }: { value: string }) {
  const copy = useAuthCopy();
  const level = strengthOf(value);
  const levelLabel = level ? copy.strength[level] : copy.strength.notSet;
  return (
    <>
      <div className="strength" data-level={level}>
        <div>
          <span />
          <span />
          <span />
        </div>
        <b>{levelLabel}</b>
      </div>
      <ul className="requirements">
        {PASSWORD_RULES.map((rule) => (
          <li key={rule.id} className={rule.test(value) ? 'met' : undefined}>
            {copy.rules[rule.id]}
          </li>
        ))}
      </ul>
    </>
  );
}
