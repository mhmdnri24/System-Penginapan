import { useEffect, useState } from "react";
import { useLocation, useNavigation } from "react-router";
import { Spinner } from "./progress";

export function PageLoader() {
  // true sejak SSR, hilang setelah React selesai hydrate
  const [reloading, setReloading] = useState(true);
  const location = useLocation();
  const navigation = useNavigation();

  useEffect(() => {
    setReloading(false);

    const show = () => setReloading(true);
    const hide = () => setReloading(false); // saat kembali dari cache browser (tombol back)

    window.addEventListener("beforeunload", show);
    window.addEventListener("pageshow", hide);
    return () => {
      window.removeEventListener("beforeunload", show);
      window.removeEventListener("pageshow", hide);
    };
  }, []);

  const changingPage =
    navigation.state !== "idle" &&
    !!navigation.location &&
    navigation.location.pathname !== location.pathname;

  if (!reloading && !changingPage) return null;

  return (
    <>
      <noscript>
        <style>{`[data-page-loader]{display:none!important}`}</style>
      </noscript>
      <div
        data-page-loader
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 grid place-items-center bg-bg/80 backdrop-blur-sm"
      >
        <div className="raised neu-raised flex flex-col items-center gap-3 rounded-4xl px-10 py-8">
          <Spinner className="h-10 w-10 motion-reduce:animate-none" />
          <p className="text-sm font-medium text-stone-600">Memuat halaman…</p>
        </div>
      </div>
    </>
  );
}