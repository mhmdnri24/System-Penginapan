import { z } from "zod";

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, "Nama pengguna minimal 2 karakter.").max(120),
  email: z.email("Format email tidak valid.").trim().toLowerCase(),
  password: z.string().max(128).optional().default(""),
  roleId: z.string().uuid("Role wajib dipilih."),
});

export const userProfileSchema = z.object({
  name: z.string().trim().min(2, "Nama pengguna minimal 2 karakter.").max(120),
  phone: z.string().trim().max(40).optional().transform((value) => value || null),
});

export const userListQuerySchema = z.object({
  search: z.string().trim().max(120).default(""),
  status: z.enum(["all", "active", "inactive"]).catch("all"),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(10),
});
