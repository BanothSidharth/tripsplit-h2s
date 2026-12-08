"use client";

import { useEffect, useState } from "react";
import { formatPaise } from "@/lib/money";

/** Horizontal bars for category and day totals. Percentages of the largest value. */
export function Bars({
  items,
  alt = false,
  currency = "INR",
}: {
  items: { label: string; paise: number }[];
  alt?: boolean;
  currency?: string;
}) {
  const max = Math.max(...items.map((item) => item.paise), 1);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {items.map((item) => (
        <div className="bar-row" key={item.label}>
          <span className="truncate">{item.label}</span>
          <span className="bar-track">
            <span
              className={`bar-fill ${alt ? "alt" : ""}`}
              style={{ width: `${Math.max(3, Math.round((item.paise / max) * 100))}%` }}
            />
          </span>
          <span className="money tiny" style={{ textAlign: "right" }}>
            {formatPaise(item.paise, currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Donut({
  items,
  total,
  currency,
}: {
  items: { label: string; paise: number; colour: string }[];
  total: number;
  currency: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 120);
    return () => clearTimeout(timer);
  }, []);

  const radius = 52;
  const stroke = 16;
  const circumference = 2 * Math.PI * radius;
  let cursor = 0;

  return (
    <div className="donut-wrap">
      <div className="donut">
        <svg viewBox="0 0 132 132" role="img" aria-label="Spending by category">
          <circle cx="66" cy="66" r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
          {items.map((item) => {
            const length = total > 0 ? (item.paise / total) * circumference : 0;
            const offset = cursor;
            cursor += length;
            return (
              <circle
                key={item.label}
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke={item.colour}
                strokeWidth={stroke}
                strokeDasharray={ready ? `${Math.max(length - 2.5, 0)} ${circumference}` : `0 ${circumference}`}
                strokeDashoffset={-offset}
              />
            );
          })}
        </svg>
        <div className="donut-centre">
          <b>{formatPaise(total, currency)}</b>
          <small>total</small>
        </div>
      </div>
      <div className="legend">
        {items.map((item) => (
          <div className="legend-row" key={item.label}>
            <span className="legend-dot" style={{ background: item.colour }} aria-hidden />
            <span>{item.label}</span>
            <b>{Math.round((item.paise / Math.max(total, 1)) * 100)}%</b>
          </div>
        ))}
      </div>
    </div>
  );
}

