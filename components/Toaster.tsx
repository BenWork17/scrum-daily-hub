"use client";

import { useEffect, useRef } from "react";

export function Toaster() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    function handler(event: Event) {
      const el = ref.current;
      if (!el) return;
      el.textContent = (event as CustomEvent<string>).detail;
      el.classList.add("show");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove("show"), 2800);
    }
    window.addEventListener("app-toast", handler);
    return () => {
      window.removeEventListener("app-toast", handler);
      window.clearTimeout(timer);
    };
  }, []);

  return <div className="toast" ref={ref} role="status" aria-live="polite" />;
}
