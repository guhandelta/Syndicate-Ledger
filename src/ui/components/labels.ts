import type { Trust } from '../../game/state';
import { ui } from '../i18n';

const TRUSTS: Trust[] = ['unknown', 'suspicious', 'caught', 'mistaken', 'verified', 'refuses'];

/** How far a person is trusted, read in the language picked each time it is looked up. */
export const TRUST_LABEL = {} as Record<Trust, string>;
for (const k of TRUSTS) Object.defineProperty(TRUST_LABEL, k, { enumerable: true, get: () => ui(`trust.${k}` as const) });
