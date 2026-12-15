export const passwordRules = {
  pwRuleLen: (p: string) => p.length >= 12,
  pwRuleUpper: (p: string) => /[A-Z]/.test(p),
  pwRuleLetter: (p: string) => /[A-Za-z]/.test(p),
  pwRuleDigit: (p: string) => /\d/.test(p),
  pwRuleSpecial: (p: string) => /[^A-Za-z0-9]/.test(p),
} as const;

export const isStrong = (p: string) => Object.values(passwordRules).every((ok) => ok(p));
