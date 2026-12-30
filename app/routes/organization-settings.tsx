import { data, Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../components/page-header";
import { Alert, Badge, Button, Card, Field, Input } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";

function actor(request: Request, auth: { organization: { id: string }; user: { id: string } }) {
  return {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: request.headers.get("user-agent") ?? null,
  };
}

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "settings.manage");
  const organization = await prisma.organization.findUnique({
    where: { id: auth.organization.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      status: true,
      createdAt: true,
      _count: { select: { properties: true, members: true } },
    },
  });

  if (!organization) {
    throw new Response("Organisasi tidak ditemukan.", { status: 404 });
  }

  return { organization };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "settings.manage");
  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim();
  const emailInput = String(form.get("email") ?? "").trim();
  const phoneInput = String(form.get("phone") ?? "").trim();
  const email = emailInput || null;
  const phone = phoneInput || null;

  if (name.length < 2 || name.length > 120) {
    return data({ ok: false, message: "Nama organisasi harus terdiri dari 2 sampai 120 karakter." }, { status: 400 });
  }
  if (email && (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) {
    return data({ ok: false, message: "Format email organisasi tidak valid." }, { status: 400 });
  }
  if (phone && phone.length > 30) {
    return data({ ok: false, message: "Nomor telepon maksimal 30 karakter." }, { status: 400 });
  }

  try {
    const current = await prisma.organization.findUnique({
      where: { id: auth.organization.id },
      select: { id: true, name: true, email: true, phone: true },
    });
    if (!current) throw new Response("Organisasi tidak ditemukan.", { status: 404 });

    await prisma.$transaction(async (tx) => {
      await tx.organization.update({
        where: { id: auth.organization.id },
        data: { name, email, phone },
      });
      await tx.activityLog.create({
        data: {
          ...actor(request, auth),
          action: "organization.settings_updated",
          entityType: "Organization",
          entityId: current.id,
          description: `Memperbarui profil organisasi ${current.name}`,
          metadata: {
            changes: {
              name: { from: current.name, to: name },
              email: { from: current.email, to: email },
              phone: { from: current.phone, to: phone },
            },
          },
        },
      });
    });

    return data({ ok: true, message: "Profil organisasi berhasil diperbarui." });
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("Organization settings update failed:", error);
    return data({ ok: false, message: "Profil organisasi gagal disimpan. Silakan coba kembali." }, { status: 500 });
  }
}

export default function OrganizationSettingsRoute() {
  const { organization } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaturan Organisasi"
        description="Kelola identitas dan informasi kontak organisasi yang digunakan di seluruh properti."
      />

      {result?.message && <Alert tone={result.ok ? "success" : "danger"} title={result.message} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Properti terdaftar</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">{organization._count.properties}</p>
          <p className="mt-1 text-xs text-slate-500">Dalam organisasi ini</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Anggota organisasi</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">{organization._count.members}</p>
          <p className="mt-1 text-xs text-slate-500">Termasuk administrator dan staf</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Status organisasi</p>
          <div className="mt-3"><Badge tone={organization.status === "active" ? "mint" : "neutral"}>{organization.status === "active" ? "Aktif" : organization.status}</Badge></div>
          <p className="mt-2 text-xs text-slate-500">Status dikelola oleh administrator sistem</p>
        </Card>
      </div>

      <Card>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-brand">Profil organisasi</h2>
            <p className="mt-1 text-sm text-slate-500">Informasi ini menjadi identitas organisasi di dalam aplikasi.</p>
          </div>
          <Badge tone="neutral">Lingkup organisasi</Badge>
        </div>

        <Form method="post" className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nama organisasi" required hint="Nama yang ditampilkan pada aplikasi dan dokumen.">
              <Input name="name" defaultValue={organization.name} required minLength={2} maxLength={120} placeholder="Nama organisasi" />
            </Field>
            <Field label="Email resmi" hint="Opsional, digunakan sebagai kontak organisasi.">
              <Input name="email" type="email" defaultValue={organization.email ?? ""} maxLength={254} placeholder="admin@perusahaan.co.id" />
            </Field>
            <Field label="Nomor telepon" hint="Opsional, sertakan kode negara jika diperlukan.">
              <Input name="phone" type="tel" defaultValue={organization.phone ?? ""} maxLength={30} placeholder="+62 812 xxxx xxxx" />
            </Field>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">Informasi sistem</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              ID organisasi dan status aktivasi dikelola oleh sistem. Pengaturan ini tidak mengubah data properti, pengguna, maupun kontrak yang sudah ada.
            </p>
            <p className="mt-3 break-all font-mono text-xs text-slate-500">ID: {organization.id}</p>
            <p className="mt-1 text-xs text-slate-500">Terdaftar: {new Date(organization.createdAt).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</p>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button type="submit" loading={busy}>Simpan Perubahan</Button>
          </div>
        </Form>
      </Card>
    </div>
  );
}
