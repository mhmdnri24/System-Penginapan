import { Outlet } from "react-router";
import { Breadcrumb } from "../components/layout/breadcrumb";
import { Navbar } from "../components/layout/navbar";
import { ToastProvider } from "../components/ui";

export default function AdminLayout() {
  return (
    <ToastProvider>
      <div className="min-h-screen flex flex-col">
        <Navbar />

        <main className="flex-1 w-full max-w-350 mx-auto px-3 md:px-6 py-6 space-y-6">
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
