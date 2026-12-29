import { Outlet, useLoaderData } from "react-router";
import type { Route } from "./+types/admin-layout";
import { Breadcrumb } from "../components/layout/breadcrumb";
import { Navbar } from "../components/layout/navbar";
import { ToastProvider } from "../components/ui";
import { PageLoader } from "../components/ui/page-loader";
import { requireUser } from "../lib/auth.server";

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireUser(request);
  return { auth };
}

export default function AdminLayout() {
  const { auth } = useLoaderData<typeof loader>();

  return (
    <ToastProvider>
      <PageLoader />
      <div className="flex min-h-screen flex-col">
        <Navbar auth={auth} />
        <main className="mx-auto w-full max-w-[1540px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-8">
          <div className="mb-5">
            <Breadcrumb />
          </div>
          <Outlet />
        </main>
        <footer className="border-t border-slate-200/70 px-4 py-5 text-center text-xs font-medium text-slate-500">
          © 2026 Admin Penginapan <span className="mx-1.5 text-slate-300">·</span> UI Design System v2.2
        </footer>
      </div>
    </ToastProvider>
  );
}
