import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigation } from "react-router";

const SHOW_DELAY = 150; // navigasi cepat tidak memunculkan loader
const MIN_VISIBLE = 400; // kalau sudah muncul, jangan langsung berkedip hilang

export function PageLoader() {
  // true sejak SSR, hilang setelah React selesai hydrate
  const [reloading, setReloading] = useState(true);
  const [visible, setVisible] = useState(true);
  const shownAt = useRef(0);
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

  const active = reloading || changingPage;

  useEffect(() => {
    const delay = active
      ? reloading
        ? 0
        : SHOW_DELAY
      : Math.max(0, MIN_VISIBLE - (performance.now() - shownAt.current));

    const timer = window.setTimeout(() => {
      if (active) shownAt.current = performance.now();
      setVisible(active);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [active, reloading]);

  return (
    <>
      <noscript>
        <style>{`[data-page-loader]{display:none!important}`}</style>
      </noscript>

      <div
        data-page-loader
        role="status"
        aria-live="polite"
        className={`fixed inset-0 z-50 grid place-items-center bg-bg/90 transition-[opacity,visibility] duration-300 ease-out motion-reduce:transition-none ${
          visible ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="flex flex-col items-center gap-3">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="h-8 w-8 animate-spin text-emerald-700 [animation-duration:900ms] motion-reduce:animate-none"
          >
            <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2.5" opacity="0.15" />
            <circle
              cx="16"
              cy="16"
              r="13"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="22 60"
            />
          </svg>
          <p className="text-sm text-stone-500">Memuat halaman…</p>
        </div>
      </div>
    </>
  );
}