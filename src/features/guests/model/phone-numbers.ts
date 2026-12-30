/** Romanian mobile numbers, however they are written: 0722 334 455, +40 (722) 334-455, 0040722334455. */

const MOBILE_DIGITS = 10;

/** The digits as people dial them here: +40 722… and 0040 722… are 0722…; other numbers keep their digits. */
export const dialledDigits = (phone: string): string => phone.replace(/\D/g, "").replace(/^(?:00)?40(?=7)/, "0");

/** A mobile number with some of its digits missing. */
export function looksTooShort(phone: string): boolean {
  const digits = dialledDigits(phone);
  return digits.startsWith("07") && digits.length < MOBILE_DIGITS;
}
