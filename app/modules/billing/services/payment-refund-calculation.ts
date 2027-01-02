export function toRefundCents(value: string | number): bigint {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Nominal refund tidak valid.");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}

export function fromRefundCents(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function assertWholeRupiah(value: bigint) {
  if (value % 100n !== 0n) throw new Error("Nominal refund harus berupa rupiah bulat.");
  if (value <= 0n) throw new Error("Nominal refund harus lebih besar dari nol.");
}
