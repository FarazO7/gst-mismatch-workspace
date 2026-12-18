const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// Standard GSTIN check digit: alternate weights 1 and 2, base 36.
export function gstinChecksum(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export function makeGstin(stateCode: string, pan: string, entity = "1"): string {
  const base = `${stateCode}${pan}${entity}Z`;
  return base + gstinChecksum(base);
}

export function isValidGstin(gstin: string): boolean {
  return (
    /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) &&
    gstinChecksum(gstin.slice(0, 14)) === gstin[14]
  );
}

export const panOf = (gstin: string) => gstin.slice(2, 12);
export const stateCodeOf = (gstin: string) => gstin.slice(0, 2);
