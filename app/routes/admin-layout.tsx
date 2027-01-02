import { Outlet, useLoaderData } from "react-router";
import type { Route } from "./+types/admin-layout";
import { Breadcrumb } from "../components/layout/breadcrumb";
import { Navbar } from "../components/layout/navbar";
import { ToastProvider } from "../components/ui";
import { PageLoader } from "../components/ui/page-loader";
import { requireUser } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { PERMISSION_DEFINITIONS } from "../lib/permissions.server";
import { Building } from "lucide-react";

export async function loader({ request }: Route.LoaderArgs) {
  const modulePermissions = PERMISSION_DEFINITIONS.filter(([code]) => code.startsWith("smart_lock.") || code.startsWith("deposits."));
  await Promise.all(modulePermissions.map(([code, module, name]) =>
    prisma.permission.upsert({ where: { code }, update: { module, name }, create: { code, module, name } }),
  ));
  const auth = await requireUser(request);
  return { auth };
}

export default function AdminLayout() {
  const { auth } = useLoaderData<typeof loader>();

  return (
    <ToastProvider>
      <PageLoader />
        <div className="app-background flex min-h-screen flex-col">
        <Navbar auth={auth} />
        <main className="mx-auto w-full max-w-[1540px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-8">
          <div className="mb-5">
            <Breadcrumb />
          </div>
          <Outlet />
        </main>
        <footer className="mt-auto border-t border-slate-200/70 bg-white/60 px-5 py-4 sm:px-8">
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Building />
              </span>
              <span>
                © 2026{" "}
                <span className="font-bold text-slate-700">
                  Admin Penginapan
                </span>
                <span className="ml-1 text-slate-400">
                  All rights reserved.
                </span>
              </span>
            </div>

            {/* <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>UI DESIGN SYSTEM</span>
              <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-500">
                v2.2
              </span>
            </div> */}
          </div>
        </footer>
      </div>
    </ToastProvider>
  );
}
