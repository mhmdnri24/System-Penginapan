import { z } from "zod";

export const RECORD_STATUS_VALUES = ["active", "inactive"] as const;

const optionalTrimmedString = z
  .string()
  .trim()
  .max(255)
  .optional()
  .transform((val) => (val === "" ? undefined : val));

export const propertyCodeSchema = z
  .string()
  .trim()
  .min(2, "Kode properti minimal 2 karakter")
  .max(40, "Kode properti maksimal 40 karakter")
  .regex(/^[A-Za-z0-9_-]+$/, "Kode properti hanya boleh berisi huruf, angka, '-' atau '_'");

export const createPropertySchema = z.object({
  code: propertyCodeSchema,
  name: z.string().trim().min(2, "Nama properti wajib diisi").max(150),
  address: optionalTrimmedString,
  city: optionalTrimmedString,
  province: optionalTrimmedString,
  postalCode: z
    .string()
    .trim()
    .max(20)
    .optional()
    .transform((val) => (val === "" ? undefined : val)),
  status: z.enum(RECORD_STATUS_VALUES).default("active"),
});

export const updatePropertySchema = z.object({
  code: propertyCodeSchema.optional(),
  name: z.string().trim().min(2, "Nama properti minimal 2 karakter").max(150).optional(),
  address: z.string().trim().max(255).nullable().optional(),
  city: z.string().trim().max(255).nullable().optional(),
  province: z.string().trim().max(255).nullable().optional(),
  postalCode: z.string().trim().max(20).nullable().optional(),
  status: z.enum(RECORD_STATUS_VALUES).optional(),
});

export const propertyListQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...RECORD_STATUS_VALUES]).optional().default("all"),
  sortBy: z.enum(["code", "name", "city", "status", "createdAt"]).optional().default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(8),
});

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type PropertyListQuery = z.infer<typeof propertyListQuerySchema>;