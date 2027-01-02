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
  const isSubmitting = navigation.state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;
  const values = actionData && "values" in actionData ? actionData.values : undefined;

  return <main className="min-h-screen grid place-items-center px-4 py-10">
    <div className="w-full max-w-5xl grid overflow-hidden rounded-[2rem] raised md:grid-cols-[1.05fr_0.95fr]">
      <section className="hidden md:flex flex-col justify-between bg-brand p-10 text-white relative overflow-hidden">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[35px] border-white/10"/><div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full border-[45px] border-white/10"/>
        <div className="relative"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-xl font-bold">P</div><div><p className="font-bold tracking-wide">PENGINAPAN</p><p className="text-[10px] tracking-[0.22em] text-white/65">PROPERTY MANAGEMENT</p></div></div></div>
        <div className="relative max-w-sm"><p className="text-xs uppercase tracking-[0.22em] text-white/65">Satu platform untuk semua properti</p><h1 className="mt-4 text-4xl font-bold leading-tight">Operasional kost lebih teratur.</h1><p className="mt-4 text-sm leading-6 text-white/75">Pantau kamar, penghuni, pembayaran, dan tim operasional dalam satu tempat.</p></div>
        <p className="relative text-xs text-white/55">© {new Date().getFullYear()} Penginapan Management</p>
      </section>
      <section className="p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
        <div className="mb-8 md:hidden flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-xl font-bold text-white">P</div><div><p className="font-bold text-brand">PENGINAPAN</p><p className="text-[10px] tracking-widest text-stone-500">PROPERTY MANAGEMENT</p></div></div>
        <div className="mb-7"><BadgeText/><h2 className="mt-2 text-2xl font-bold text-brand">Selamat datang kembali</h2><p className="mt-1 text-sm text-stone-500">Masuk untuk melanjutkan pengelolaan properti.</p></div>
        <Form method="post" className="space-y-5">
          <input type="hidden" name="returnTo" value={returnTo}/>
          {actionData && "formError" in actionData && actionData.formError && <Alert tone="danger" title="Tidak dapat masuk">{actionData.formError}</Alert>}
          <Field label="Alamat email" htmlFor="email" required error={errors?.email?.[0]}><Input id="email" name="email" type="email" autoComplete="email" placeholder="nama@email.com" icon="M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 7l9 6 9-6" defaultValue={values?.email ?? ""} status={errors?.email ? "error" : "default"} required/></Field>
          <Field label="Password" htmlFor="password" required error={errors?.password?.[0]}><Input id="password" name="password" type="password" autoComplete="current-password" placeholder="Masukkan password" icon="M7 10V7a5 5 0 0110 0v3M5 10h14v11H5z" status={errors?.password ? "error" : "default"} required/></Field>
          <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>Masuk ke Dashboard <Icon d="M5 12h14M13 6l6 6-6 6"/></Button>
        </Form>
        <p className="mt-7 text-center text-sm text-stone-500">Belum memiliki akun? <Link to="/register" className="font-bold text-brand hover:underline">Daftar organisasi</Link></p>
        <p className="mt-3 text-center text-sm text-stone-500">Penghuni? <Link to="/portal/login" className="font-bold text-emerald-700 hover:underline">Masuk ke Portal Penghuni</Link></p>
      </section>
    </div>
  </main>;
}

function BadgeText() {
  return <span className="inline-flex items-center gap-2 rounded-full bg-mint/60 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-brand"><span className="h-1.5 w-1.5 rounded-full bg-brand"/>Portal Pengelola</span>;
}
