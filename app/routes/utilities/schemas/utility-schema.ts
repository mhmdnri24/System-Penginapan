import { z } from "zod";

const money = z.coerce.number().finite().min(0, "Nominal tidak boleh negatif").max(9_999_999_999_999);
const uuid = z.string().uuid("Data pilihan tidak valid");
const optionalMoney = z.preprocess((value) => value === "" || value === null ? undefined : value, money.optional());

export const utilityConfigSchema = z.object({
  roomId: uuid,
  utilityType: z.enum(["electricity", "water"]),
  billingType: z.enum(["included", "fixed", "metered"]),
  fixedAmount: optionalMoney,
  unitPrice: optionalMoney,
  effectiveFrom: z.string().min(1).transform((v) => new Date(v)),
  effectiveUntil: z.string().optional().transform((v) => v ? new Date(v) : null),
  isActive: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
}).superRefine((v, ctx) => {
  if (v.billingType === "fixed" && v.fixedAmount === undefined) ctx.addIssue({ code: "custom", path: ["fixedAmount"], message: "Nominal tarif tetap wajib diisi." });
  if (v.billingType === "metered" && v.unitPrice === undefined) ctx.addIssue({ code: "custom", path: ["unitPrice"], message: "Harga per unit wajib diisi." });
  if (v.effectiveUntil && v.effectiveUntil < v.effectiveFrom) ctx.addIssue({ code: "custom", path: ["effectiveUntil"], message: "Tanggal akhir harus setelah tanggal mulai." });
});

export const utilityMeterSchema = z.object({
  roomId: uuid,
  utilityType: z.enum(["electricity", "water"]),
  meterNumber: z.string().trim().min(1, "Nomor meter wajib diisi.").max(80),
  unit: z.string().trim().min(1).max(20),
  installedAt: z.string().optional().transform((v) => v ? new Date(v) : null),
  isActive: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
});

export const utilityReadingSchema = z.object({
  utilityMeterId: uuid,
  readingDate: z.string().min(1).transform((v) => new Date(v)),
  currentValue: z.coerce.number().finite().min(0, "Angka meter tidak boleh negatif."),
  unitPrice: money.optional(),
  notes: z.string().trim().max(500).optional().transform((v) => v || null),
});
