import { Outlet, useLoaderData } from "react-router";
import type { Route } from "./+types/admin-layout";
import { Breadcrumb } from "../components/layout/breadcrumb";
import { Navbar } from "../components/layout/navbar";
import { ToastProvider } from "../components/ui";
import { PageLoader } from "../components/ui/page-loader";
import { requireUser } from "../lib/auth.server";

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireUser(request);

  return {
    auth,
  };
}

export default function AdminLayout() {
  const { auth } = useLoaderData<typeof loader>();

  return (
    <ToastProvider>
      <PageLoader />

      <div className="min-h-screen flex flex-col">
        <Navbar auth={auth} />

        <main className="flex-1 w-full max-w-360 mx-auto px-3 md:px-6 py-3 space-y-4">
          <Breadcrumb />
          <Outlet />
        </main>

        <footer className="text-center text-xs text-stone-500 pb-6">
          © 2026 Admin Penginapan · UI Design System v2.1
        </footer>
      </div>
    </ToastProvider>
  );
}