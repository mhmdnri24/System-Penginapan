import { prisma } from "../app/lib/db.server";
import { todayInTimezone } from "../app/modules/billing/services/billing-calendar.server";
import { runScheduledBilling } from "../app/modules/billing/services/billing-invoice.server";

async function main() {
  const properties = await prisma.property.findMany({
    where: { status: "active" },
    select: {
      id: true,
      code: true,
      name: true,
      settings: {
        select: {
          timezone: true,
          billingAnchorDay: true,
          invoiceGenerationOffsetDays: true,
        },
      },
    },
    orderBy: [{ organizationId: "asc" }, { code: "asc" }],
  });

  let dueCount = 0;
  let completedCount = 0;
  let failedCount = 0;

  for (const property of properties) {
    const timezone = property.settings?.timezone ?? "Asia/Jakarta";
    const runDate = todayInTimezone(timezone);
    const anchorDay = property.settings?.billingAnchorDay ?? 28;
    const offsetDays = property.settings?.invoiceGenerationOffsetDays ?? 3;

    try {
      const { scheduledBillingAnchor } = await import(
        "../app/modules/billing/services/billing-calendar.server"
      );
      if (!scheduledBillingAnchor(runDate, anchorDay, offsetDays)) continue;

      dueCount += 1;
      const result = await runScheduledBilling(property.id, runDate);
      if (result.status === "completed" || result.status === "completed_with_errors") {
        completedCount += 1;
      } else {
        failedCount += 1;
      }
      process.stdout.write(
        JSON.stringify({
          propertyId: property.id,
          propertyCode: property.code,
          runDate,
          billingRunId: result.id,
          status: result.status,
          generatedCount: result.generatedCount,
          skippedCount: result.skippedCount,
          failedCount: result.failedCount,
        }) + "\n",
      );
      if (result.status !== "completed") failedCount += 0;
    } catch (error) {
      failedCount += 1;
      process.stderr.write(
        JSON.stringify({
          propertyId: property.id,
          propertyCode: property.code,
          runDate,
          error: error instanceof Error ? error.message : String(error),
        }) + "\n",
      );
    }
  }

  process.stdout.write(
    JSON.stringify({ scannedProperties: properties.length, dueCount, completedCount, failedCount }) + "\n",
  );
  if (failedCount > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + "\n");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
