import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { accent } from "./config/theme";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Urbanist:wght@400;500;600;700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" style={{ "--accent": accent } as React.CSSProperties}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="font-sans">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Oops!";
  let detail = "Terjadi kesalahan yang tidak terduga.";

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? "404" : error.status === 403 ? "Akses ditolak" : `Error ${error.status}`;
    detail =
      error.status === 404
        ? "Halaman yang kamu cari tidak ditemukan."
        : error.status === 403
          ? "Akun kamu belum memiliki permission untuk membuka halaman ini."
          : error.statusText || detail;
  } else if (import.meta.env.DEV && error instanceof Error) {
    detail = error.message;
  }

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="raised rounded-3xl p-8 max-w-md w-full text-center">
        <h1 className="text-4xl font-bold text-brand">{title}</h1>
        <p className="mt-2 text-sm text-stone-600">{detail}</p>
        <a href="/" className="btn-primary inline-block mt-6 px-8 py-2.5 rounded-xl text-sm font-semibold">
          Kembali ke Dashboard
        </a>
      </div>
    </main>
  );
}
