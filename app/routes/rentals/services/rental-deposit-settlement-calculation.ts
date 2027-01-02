export function toDepositCents(value: string | number): bigint {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Nominal deposit harus berupa angka dengan maksimal dua desimal.");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}

export function fromDepositCents(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function calculateDepositSettlement(receivedAmount: string | number, deductions: Array<string | number>) {
  const received = toDepositCents(receivedAmount);
  if (received <= 0n) throw new Error("Deposit yang diterima harus lebih besar dari nol.");
  const deductionTotal = deductions.reduce((sum, amount) => {
    const cents = toDepositCents(amount);
    if (cents <= 0n) throw new Error("Setiap potongan harus lebih besar dari nol.");
    return sum + cents;
  }, 0n);
  if (deductionTotal > received) throw new Error("Total potongan tidak boleh melebihi deposit yang benar-benar diterima.");
  return {
    receivedAmount: fromDepositCents(received),
    deductionTotal: fromDepositCents(deductionTotal),
    refundAmount: fromDepositCents(received - deductionTotal),
  };
}
