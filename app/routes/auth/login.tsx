import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { getOptionalUser } from "../../lib/auth.server";
import { loginAction } from "../../lib/auth-actions.server";
import { Alert, Button, Field, Input } from "../../components/ui";
import { Icon } from "../../components/icon";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  if (user) throw redirect("/");
  const url = new URL(request.url);
  return { returnTo: url.searchParams.get("returnTo") ?? "/" };
}

export async function action({ request }: Route.ActionArgs) {
  return loginAction(request);
}

export default function LoginRoute() {
  const { returnTo } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [showPassword, setShowPassword] = useState(false);
  const isSubmitting = navigation.state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;
  const values = actionData && "values" in actionData ? actionData.values : undefined;

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#f3f6f5] px-4 py-8 sm:px-6 lg:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-36 top-[-10rem] h-[30rem] w-[30rem] rounded-full bg-emerald-200/35 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-24 h-[34rem] w-[34rem] rounded-full bg-sky-100/70 blur-3xl" />

      <div className="relative grid w-full max-w-[1100px] overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_30px_100px_-42px_rgba(15,42,35,0.32)] lg:min-h-[660px] lg:grid-cols-[1.02fr_0.98fr]">
        <section className="relative hidden overflow-hidden bg-[#102f29] px-10 py-11 text-white lg:flex lg:flex-col lg:justify-between xl:px-14 xl:py-14">
          <div aria-hidden="true" className="absolute -right-36 -top-32 h-[32rem] w-[32rem] rounded-full border border-white/[0.08]" />
          <div aria-hidden="true" className="absolute -right-20 -top-16 h-[25rem] w-[25rem] rounded-full border border-white/[0.08]" />
          <div aria-hidden="true" className="absolute -bottom-44 -left-36 h-[31rem] w-[31rem] rounded-full bg-emerald-400/[0.08] blur-2xl" />
          <div aria-hidden="true" className="absolute bottom-24 right-10 h-40 w-40 rounded-full bg-emerald-300/[0.08] blur-2xl" />

          <div className="relative flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/15 bg-white/10 text-xl font-extrabold tracking-tight shadow-inner">P</div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em]">PENGINAPAN</p>
              <p className="mt-1 text-[9px] font-semibold tracking-[0.24em] text-emerald-100/60">PROPERTY MANAGEMENT</p>
            </div>
          </div>

          <div className="relative max-w-md pb-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-200/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-100/85">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              Workspace pengelola
            </span>
            <h1 className="mt-7 text-[2.65rem] font-semibold leading-[1.12] tracking-[-0.045em] xl:text-5xl">
              Kelola properti dengan lebih <span className="text-emerald-300">terarah.</span>
            </h1>
            <p className="mt-6 max-w-sm text-sm leading-7 text-emerald-50/65">
              Satu ruang kerja untuk mengelola kamar, penghuni, tagihan, pembayaran, dan aktivitas operasional.
            </p>

            <div className="mt-10 grid max-w-sm grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-sm">
                <div className="mb-3 grid h-8 w-8 place-items-center rounded-xl bg-emerald-300/15 text-emerald-200">
                  <Icon className="h-4 w-4" d="M3 10.5 12 3l9 7.5V21H3zM9 21v-6h6v6" />
                </div>
                <p className="text-xs font-semibold text-white">Manajemen kamar</p>
                <p className="mt-1 text-[10px] leading-4 text-emerald-50/50">Data properti lebih tertata</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-sm">
                <div className="mb-3 grid h-8 w-8 place-items-center rounded-xl bg-emerald-300/15 text-emerald-200">
                  <Icon className="h-4 w-4" d="M4 5h16v14H4zM8 9h8M8 13h5" />
                </div>
                <p className="text-xs font-semibold text-white">Kontrol tagihan</p>
                <p className="mt-1 text-[10px] leading-4 text-emerald-50/50">Pantau transaksi terpusat</p>
              </div>
            </div>
          </div>

          <p className="relative text-[10px] tracking-wide text-emerald-100/40">© {new Date().getFullYear()} Penginapan Management. All rights reserved.</p>
        </section>

        <section className="flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12 lg:px-12 xl:px-16">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#123b31] text-lg font-extrabold text-white shadow-lg shadow-emerald-950/15">P</div>
            <div>
              <p className="text-sm font-extrabold tracking-[0.16em] text-[#173c32]">PENGINAPAN</p>
              <p className="mt-0.5 text-[9px] font-semibold tracking-[0.2em] text-slate-400">PROPERTY MANAGEMENT</p>
            </div>
          </div>

          <div className="mb-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-700">Portal pengelola</p>
            <h2 className="mt-3 text-[2rem] font-semibold tracking-[-0.04em] text-slate-900 sm:text-[2.25rem]">Selamat datang kembali</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Masuk ke akun Anda untuk melanjutkan aktivitas pengelolaan properti.</p>
          </div>

          <Form method="post" className="space-y-5">
            <input type="hidden" name="returnTo" value={returnTo} />
            {actionData && "formError" in actionData && actionData.formError && (
              <Alert tone="danger" title="Login belum berhasil">{actionData.formError}</Alert>
            )}

            <Field label="Alamat email" htmlFor="email" required error={errors?.email?.[0]}>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@perusahaan.com"
                icon="M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 7l9 6 9-6"
                defaultValue={values?.email ?? ""}
                status={errors?.email ? "error" : "default"}
                className="min-h-[54px] rounded-xl border-slate-200 bg-slate-50/70 px-4 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-600/10"
                required
              />
            </Field>

            <Field label="Password" htmlFor="password" required error={errors?.password?.[0]}>
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Masukkan password"
                icon="M7 10V7a5 5 0 0110 0v3M5 10h14v11H5z"
                status={errors?.password ? "error" : "default"}
                className="min-h-[54px] rounded-xl border-slate-200 bg-slate-50/70 px-4 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-600/10"
                required
                suffix={
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="rounded-md px-1 py-1 text-xs font-semibold text-slate-500 transition hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  >
                    {showPassword ? "Sembunyikan" : "Lihat"}
                  </button>
                }
              />
            </Field>

            <Button
              type="submit"
              className="mt-2 min-h-[54px] w-full rounded-xl bg-[#14785b] text-sm font-bold shadow-[0_10px_22px_-10px_rgba(20,120,91,0.75)] transition hover:bg-[#10664d] hover:shadow-[0_12px_25px_-10px_rgba(20,120,91,0.8)]"
              size="lg"
              loading={isSubmitting}
            >
              Masuk ke Dashboard
              <Icon className="h-4 w-4" d="M5 12h14M13 6l6 6-6 6" />
            </Button>
          </Form>

          <div className="mt-8 border-t border-slate-100 pt-6">
            <p className="text-center text-sm text-slate-500">
              Belum memiliki akun? <Link to="/register" className="font-bold text-emerald-700 transition hover:text-emerald-800 hover:underline">Daftar organisasi</Link>
            </p>
            <p className="mt-4 text-center text-sm text-slate-500">
              Masuk sebagai penghuni? <Link to="/portal/login" className="font-bold text-emerald-700 transition hover:text-emerald-800 hover:underline">Buka Portal Penghuni</Link>
            </p>
          </div>

          <p className="mt-9 text-center text-[10px] leading-5 text-slate-400">Akses khusus pengelola dan staf yang telah terdaftar.</p>
        </section>
      </div>
    </main>
  );
}
