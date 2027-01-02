import { prisma } from "../app/lib/db.server";
import { generateInitialInvoice } from "../app/modules/billing/services/billing-invoice.server";

const TARGET_RENTAL_ID = "37174ad7-9573-4625-b98f-a8d192979706";
const EXPECTED_PROPERTY_CODE = "SL-TEST";

async function main() {
  const confirmed = process.argv.includes("--confirm");
  const rental = await prisma.rental.findUnique({
    where: { id: TARGET_RENTAL_ID },
    include: {
      property: { select: { code: true, name: true } },
      residents: {
        where: { status: "active" },
        select: { isPrimary: true },
      },
      _count: { select: { invoices: true } },
    },
  });

  if (!rental) throw new Error("Rental target tidak ditemukan pada DATABASE_URL aktif.");
  if (rental.property.code !== EXPECTED_PROPERTY_CODE) {
    throw new Error(
      `Target guard gagal: rental berada di properti ${rental.property.code}, bukan ${EXPECTED_PROPERTY_CODE}. Tidak ada perubahan dibuat.`,
    );
  }

  const primaryResidentCount = rental.residents.filter((resident) => resident.isPrimary).length;
  process.stdout.write(
    JSON.stringify({
      mode: confirmed ? "confirmed" : "dry-run",
      rentalId: rental.id,
      rentalCode: rental.rentalCode,
      status: rental.status,
      propertyCode: rental.property.code,
      propertyName: rental.property.name,
      startDate: rental.startDate.toISOString().slice(0, 10),
      endDate: rental.endDate?.toISOString().slice(0, 10) ?? null,
      monthlyRent: rental.rentalPrice.toString(),
      activePrimaryResidents: primaryResidentCount,
      existingInvoiceCount: rental._count.invoices,
    }, null, 2) + "\n",
  );

  if (!confirmed) {
    process.stdout.write("DRY-RUN: belum ada invoice yang dibuat. Jalankan ulang dengan --confirm untuk menerbitkan invoice melalui Billing Engine.\n");
    return;
  }

  if (rental.status !== "active") throw new Error("Rental target tidak aktif. Invoice tidak dibuat.");
  if (primaryResidentCount !== 1) {
    throw new Error(`Dibutuhkan tepat satu penghuni utama aktif; ditemukan ${primaryResidentCount}. Invoice tidak dibuat.`);
  }

  const invoice = await generateInitialInvoice(TARGET_RENTAL_ID);
  if (!invoice.periodStart || !invoice.periodEndExclusive) {
    throw new Error(
      `Invoice ${invoice.id} tersimpan tetapi tanggal periodenya kosong. Hentikan proses dan periksa record invoice sebelum melanjutkan.`,
    );
  }

  process.stdout.write(
    JSON.stringify({
      result: "success",
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      invoiceType: invoice.invoiceType,
      periodStart: invoice.periodStart.toISOString().slice(0, 10),
      periodEndExclusive: invoice.periodEndExclusive.toISOString().slice(0, 10),
      totalAmount: invoice.totalAmount.toString(),
      status: invoice.status,
      itemCount: invoice.items.length,
      note: "Jika invoice untuk periode rental ini sudah ada, Billing Engine mengembalikan record yang ada (idempotent).",
    }, null, 2) + "\n",
  );
}

main()
  .catch((error) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + "\n");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
