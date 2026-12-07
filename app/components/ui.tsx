"use client";

import { useEffect, useRef, useState } from "react";
import { formatPaise } from "@/lib/money";

export function Money({
  paise,
  signed = false,
  className = "",
  currency = "INR",
}: {
  paise: number;
  signed?: boolean;
  className?: string;
  currency?: string;
}) {
  const prefix = signed && paise > 0 ? "+" : "";
  return (
    <span className={`money ${className}`}>
      {prefix}
      {formatPaise(paise, currency)}
    </span>
  );
}

/** Counts a balance into view. Skipped entirely for reduced-motion visitors. */
export function CountUp({
  paise,
  className = "",
  currency = "INR",
}: {
  paise: number;
  className?: string;
  currency?: string;
}) {
  const [shown, setShown] = useState(paise);
  const from = useRef(paise);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(paise);
      from.current = paise;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    const delta = paise - origin;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 620);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(origin + delta * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    from.current = paise;
    return () => cancelAnimationFrame(frame);
  }, [paise]);

  return <span className={`money ${className}`}>{formatPaise(shown, currency)}</span>;
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? <p className="tiny muted">{hint}</p> : null}
    </div>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 4200);
    return () => clearTimeout(timer);
  }, [message, onDone, message]);

  if (!message) return null;
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}

export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 14 }}>
          <h2>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ title, body, icon = "✳" }: { title: string; body: string; icon?: string }) {
  return (
    <div className="empty">
      <p aria-hidden style={{ fontSize: 26, lineHeight: 1, marginBottom: 10, opacity: 0.75 }}>
        {icon}
      </p>
      <p style={{ fontWeight: 650, color: "var(--ink)", marginBottom: 4 }}>{title}</p>
      <p className="small">{body}</p>
    </div>
  );
}
