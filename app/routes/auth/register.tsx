import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/register";
import { getOptionalUser } from "../../lib/auth.server";
import { registerAction } from "../../lib/auth-actions.server";
import { Alert, Button, Field, Input } from "../../components/ui";
import { Icon } from "../../components/icon";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  if (user) throw redirect("/");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  return registerAction(request);
}

export default function RegisterRoute() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;
  const values = actionData && "values" in actionData ? actionData.values : undefined;

  return <main className="min-h-screen grid place-items-center px-4 py-10">
    <div className="w-full max-w-5xl grid overflow-hidden rounded-[2rem] raised md:grid-cols-[0.9fr_1.1fr]">
      <section className="hidden md:flex flex-col justify-between bg-brand p-10 text-white relative overflow-hidden">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[35px] border-white/10"/><div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full border-[45px] border-white/10"/>
        <div className="relative"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-xl font-bold">P</div><p className="mt-3 font-bold tracking-wide">PENGINAPAN</p><p className="text-[10px] tracking-[0.22em] text-white/65">PROPERTY MANAGEMENT</p></div>
        <div className="relative max-w-sm"><p className="text-xs uppercase tracking-[0.22em] text-white/65">Mulai dari satu akun</p><h1 className="mt-4 text-4xl font-bold leading-tight">Bangun pengelolaan properti yang lebih rapi.</h1><p className="mt-4 text-sm leading-6 text-white/75">Buat organisasi, undang tim, dan atur hak akses sesuai tanggung jawab masing-masing.</p></div>
        <p className="relative text-xs text-white/55">© {new Date().getFullYear()} Penginapan Management</p>
      </section>
      <section className="p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
        <div className="mb-8 md:hidden flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-xl font-bold text-white">P</div><div><p className="font-bold text-brand">PENGINAPAN</p><p className="text-[10px] tracking-widest text-stone-500">PROPERTY MANAGEMENT</p></div></div>
        <div className="mb-6"><span className="inline-flex items-center gap-2 rounded-full bg-mint/60 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-brand"><span className="h-1.5 w-1.5 rounded-full bg-brand"/>Pendaftaran organisasi</span><h2 className="mt-3 text-2xl font-bold text-brand">Buat akun baru</h2><p className="mt-1 text-sm text-stone-500">Daftarkan organisasi dan akun pemilik properti.</p></div>
        <Form method="post" className="space-y-4">
          {actionData && "formError" in actionData && actionData.formError && <Alert tone="danger" title="Pendaftaran gagal">{actionData.formError}</Alert>}
          <Field label="Nama organisasi / usaha" htmlFor="organizationName" required error={errors?.organizationName?.[0]}><Input id="organizationName" name="organizationName" placeholder="Contoh: Kost Sejahtera" icon="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" defaultValue={values?.organizationName ?? ""} status={errors?.organizationName ? "error" : "default"} required/></Field>
          <Field label="Nama pemilik" htmlFor="name" required error={errors?.name?.[0]}><Input id="name" name="name" autoComplete="name" placeholder="Nama lengkap" icon="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6" defaultValue={values?.name ?? ""} status={errors?.name ? "error" : "default"} required/></Field>
          <Field label="Alamat email" htmlFor="email" required error={errors?.email?.[0]}><Input id="email" name="email" type="email" autoComplete="email" placeholder="nama@email.com" icon="M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 7l9 6 9-6" defaultValue={values?.email ?? ""} status={errors?.email ? "error" : "default"} required/></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Password" htmlFor="password" required error={errors?.password?.[0]}><Input id="password" name="password" type="password" autoComplete="new-password" placeholder="Minimal 8 karakter" icon="M7 10V7a5 5 0 0110 0v3M5 10h14v11H5z" status={errors?.password ? "error" : "default"} required minLength={8}/></Field><Field label="Ulangi password" htmlFor="confirmPassword" required error={errors?.confirmPassword?.[0]}><Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" placeholder="Ulangi password" icon="M7 10V7a5 5 0 0110 0v3M5 10h14v11H5z" status={errors?.confirmPassword ? "error" : "default"} required minLength={8}/></Field></div>
          <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>Buat Organisasi <Icon d="M5 12h14M13 6l6 6-6 6"/></Button>
        </Form>
        <p className="mt-6 text-center text-sm text-stone-500">Sudah memiliki akun? <Link to="/login" className="font-bold text-brand hover:underline">Masuk</Link></p>
      </section>
    </div>
  </main>;
}
