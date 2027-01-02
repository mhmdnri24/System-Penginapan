import "dotenv/config";
import { assessLateFees } from "../app/modules/billing/services/late-fee.server";

async function main() {
  const result = await assessLateFees(new Date());
  console.log(JSON.stringify({ job: "late-fee-assessment", ...result }));
  if (result.failedCount > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(JSON.stringify({ job: "late-fee-assessment", fatal: error instanceof Error ? error.message : "Unknown error" }));
  process.exitCode = 1;
});
