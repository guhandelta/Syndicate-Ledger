/** The stand-in for carried number `i` (counted from 0) in the exhibits. */
export const carryToken = (i: number) => `‹${i + 1}›`;

/** Carried number `i` as the exhibits show it: its token when there is a carry for that slot, else the plain value. */
export const showCarried = (carry: number[] | undefined, i: number, value: number | string) => (carry && i < carry.length ? carryToken(i) : String(value));
