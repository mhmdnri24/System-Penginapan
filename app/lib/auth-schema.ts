import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Format email tidak valid.")
  .max(254, "Email terlalu panjang.")
  .transform((value) => value.toLowerCase());

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password wajib diisi.").max(128),
});

export const registerSchema = z
  .object({
    organizationName: z.string().trim().min(2, "Nama organisasi minimal 2 karakter.").max(120),
    name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
    email: emailSchema,
    password: z
      .string()
      .min(8, "Password minimal 8 karakter.")
      .max(72, "Password maksimal 72 karakter untuk bcrypt."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Konfirmasi password tidak sama.",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
