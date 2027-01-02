import "dotenv/config";
import { prisma } from "../app/lib/db.server";
import { reconcilePendingMidtransTransactions } from "../app/modules/billing/integrations/midtrans/midtrans.server";

function positiveIntegerEnv(name: string, fallback: number, max: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} harus berupa bilangan bulat 1 sampai ${max}.`);
  }
  return value;
}

async function main() {
  const olderThanMinutes = positiveIntegerEnv("MIDTRANS_RECONCILE_OLDER_THAN_MINUTES", 5, 10_080);
  const limit = positiveIntegerEnv("MIDTRANS_RECONCILE_LIMIT", 50, 500);
  const results = await reconcilePendingMidtransTransactions({ olderThanMinutes, limit });
  const summary = {
    job: "midtrans-reconciliation",
    olderThanMinutes,
    limit,
    scanned: results.length,
    processed: results.filter((item) => item.result === "processed").length,
    skipped: results.filter((item) => item.result === "skipped").length,
    failed: results.filter((item) => item.result === "failed").length,
    results,
  };
  process.stdout.write(JSON.stringify(summary) + "\n");
  if (summary.failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    process.stderr.write(JSON.stringify({
      job: "midtrans-reconciliation",
      fatal: error instanceof Error ? error.message : String(error),
    }) + "\n");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
