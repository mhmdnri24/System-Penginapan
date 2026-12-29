import { z } from "zod";

export const ROOM_STATUS_VALUES = ["active", "maintenance", "inactive"] as const;

const money = z.coerce.number().min(0, "Nominal tidak boleh negatif").max(9_999_999_999_999);

export const roomSchema = z.object({
  floorId: z.string().uuid("Lantai wajib dipilih"),
  roomTypeId: z.string().uuid("Tipe kamar wajib dipilih"),
  code: z
    .string()
    .trim()
    .min(1, "Kode kamar wajib diisi")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Kode hanya boleh huruf, angka, '-' atau '_'"),
  name: z.string().trim().max(150).optional().transform((v) => v || null),
  capacity: z.coerce.number().int().min(1, "Kapasitas minimal 1").max(50),
  monthlyPrice: money,
  depositAmount: money,
  status: z.enum(ROOM_STATUS_VALUES).default("active"),
});

export const roomListQuerySchema = z.object({
  search: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...ROOM_STATUS_VALUES]).catch("all"),
  sortBy: z.enum(["code", "monthlyPrice", "capacity", "status", "createdAt"]).catch("createdAt"),
  sortDir: z.enum(["asc", "desc"]).catch("desc"),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(8),
});