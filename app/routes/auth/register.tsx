import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { getOptionalUser } from "../../lib/auth.server";
import { registerAction } from "../../lib/auth-actions.server";


export async function loader({ request }: LoaderFunctionArgs) {
  const user = await getOptionalUser(request);
  if (user) throw redirect("/dashboard");
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  return registerAction(request);
}

export default function RegisterRoute() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;
  const values = actionData && "values" in actionData ? actionData.values : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-canvas,#f7f8f6)] px-4 py-10">
      <div className="w-full max-w-lg space-y-7">
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-700 text-xl font-bold text-white">K</div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Buat akun organisasi</h1>
          <p className="mt-2 text-sm text-slate-500">Mulai kelola properti kost dari satu tempat.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <Form method="post" className="space-y-4">
            {actionData && "formError" in actionData && actionData.formError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionData.formError}</div>
            ) : null}
            <div className="space-y-1.5">
              <label htmlFor="organizationName" className="text-sm font-medium text-slate-700">Nama organisasi / usaha</label>
              <input id="organizationName" name="organizationName" required defaultValue={values?.organizationName ?? ""} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="Contoh: Kost Sejahtera" />
              {errors?.organizationName?.[0] ? <p className="text-xs text-red-600">{errors.organizationName[0]}</p> : null}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="name" className="text-sm font-medium text-slate-700">Nama pemilik</label>
              <input id="name" name="name" autoComplete="name" required defaultValue={values?.name ?? ""} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="Nama lengkap" />
              {errors?.name?.[0] ? <p className="text-xs text-red-600">{errors.name[0]}</p> : null}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required defaultValue={values?.email ?? ""} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="nama@email.com" />
              {errors?.email?.[0] ? <p className="text-xs text-red-600">{errors.email[0]}</p> : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
                <input id="password" name="password" type="password" autoComplete="new-password" required className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="Min. 8 karakter" />
                {errors?.password?.[0] ? <p className="text-xs text-red-600">{errors.password[0]}</p> : null}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmPassword" className="text-sm font-medium text-slate-700">Ulangi password</label>
                <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="Ulangi password" />
                {errors?.confirmPassword?.[0] ? <p className="text-xs text-red-600">{errors.confirmPassword[0]}</p> : null}
              </div>
            </div>
            <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? "Membuat akun..." : "Buat akun"}
            </button>
          </Form>
          <p className="mt-6 text-center text-sm text-slate-500">Sudah memiliki akun? <Link to="/login" className="font-semibold text-emerald-700 hover:underline">Masuk</Link></p>
        </div>
      </div>
    </main>
  );
}
