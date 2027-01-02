import "dotenv/config";
import { assessLateFees } from "../app/modules/billing/services/late-fee.server";

function readInvoiceId(args: string[]) {
  const values = args.filter((arg) => arg.startsWith("--invoice-id="));
  if (values.length > 1) throw new Error("Gunakan hanya satu --invoice-id.");
  if (args.some((arg) => arg === "--invoice-id")) {
    throw new Error("Format: --invoice-id=<UUID>.");
  }
  const value = values[0]?.slice("--invoice-id=".length);
  if (!value) return undefined;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error("Invoice ID harus berupa UUID yang valid.");
  }
  return value;
}

async function main() {
  const invoiceId = readInvoiceId(process.argv.slice(2));
  const result = await assessLateFees(new Date(), invoiceId);
  console.log(JSON.stringify({
    job: "late-fee-assessment",
    scope: invoiceId ? "single-invoice" : "all-eligible-invoices",
    invoiceId: invoiceId ?? null,
    ...result,
  }));
  if (result.failedCount > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(JSON.stringify({ job: "late-fee-assessment", fatal: error instanceof Error ? error.message : "Unknown error" }));
  process.exitCode = 1;
});
