# 1. Validasi schema menggunakan Prisma CLI project
npx prisma validate --schema prisma/schema.prisma

# 2. Terapkan migration
npx prisma migrate deploy --schema prisma/schema.prisma

# 3. Regenerate Prisma Client
npx prisma generate --schema prisma/schema.prisma