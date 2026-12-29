import { z } from "zod";

export const RESIDENT_STATUS_VALUES = ["active", "inactive"] as const;

const text = z.string().trim().max(150).default("").transform((v) => v || null);
const phone = z
  .string()
  .trim()
  .regex(/^(\+?[0-9]{8,15})?$/, "Nomor telepon tidak valid")
  .default("")
  .transform((v) => v || null);

export const residentSchema = z.object({
  residentCode: z
    .string()
    .trim()
    .min(2, "Kode penghuni minimal 2 karakter")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Kode hanya boleh huruf, angka, '-' atau '_'"),
  fullName: z.string().trim().min(2, "Nama lengkap wajib diisi").max(150),
  nik: z.string().trim().regex(/^([0-9]{16})?$/, "NIK harus 16 digit").default("").transform((v) => v || null),
  phone,
  email: z
    .union([z.literal(""), z.string().trim().email("Email tidak valid")])
    .default("")
    .transform((v) => v || null),
  emergencyName: text,
  emergencyPhone: phone,
  status: z.enum(RESIDENT_STATUS_VALUES).default("active"),
});

export const residentListQuerySchema = z.object({
  search: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...RESIDENT_STATUS_VALUES]).catch("all"),
  sortBy: z.enum(["residentCode", "fullName", "status", "createdAt"]).catch("createdAt"),
  sortDir: z.enum(["asc", "desc"]).catch("desc"),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(8),
});