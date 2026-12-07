"use client";

import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/types";
import { formatPaise } from "@/lib/money";
import { CountUp, Money } from "./ui";
import type { TabProps } from "./types";

function Bars({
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

export default function SettleTab({ data, mutate, onToast }: TabProps) {
  const [busy, setBusy] = useState(false);
  const ledger = data.ledger;
  const currency = data.trip.currency;
  const closed = data.trip.status === "closed";
  const isAdmin = data.me?.role === "admin" || data.me?.id === data.trip.adminMemberId;

  const categoryItems = ledger.categoryTotals.map((row) => {
    const meta = CATEGORIES.find((item) => item.id === (row.category as Category));
    return { label: `${meta?.icon ?? ""} ${meta?.label ?? row.category}`, paise: row.paise };
  });

  const dayItems = ledger.dayTotals.map((row) => ({
    label: row.day.slice(5),
    paise: row.paise,
  }));

  /** A free byproduct of already having the ledger: one tap, a spreadsheet the group can keep. */
  function exportCsv() {
    const header = ["date", "title", "category", "paid_by", "amount_inr", "participants"];
    const rows = ledger.expenses.map((row) => [
      row.occurredOn,
      row.title,
      row.category,
      row.paidByName,
      (row.totalPaise / 100).toFixed(2),
      row.participants.map((person) => `${person.name} ${(person.paise / 100).toFixed(2)}`).join(" | "),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `tripsplit-${data.trip.code}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onToast("Expenses exported as CSV");
  }

  return (
    <div className="stack stagger">
      <div className="card">
        <div className="row-between" style={{ alignItems: "flex-start", gap: 12 }}>
          <div>
            <p className="tiny muted">{closed ? "Trip closed" : "Live preview"}</p>
            <p className="amount" style={{ fontSize: 30 }}>
              <CountUp paise={ledger.totalPaise} currency={currency} />
            </p>
            <p className="tiny muted">
              {ledger.expenses.length} expenses · {ledger.people.length} travellers ·{" "}
              {formatPaise(Math.round(ledger.totalPaise / Math.max(ledger.people.length, 1)), currency)} average
            </p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              className={closed ? "btn btn-sm" : "btn btn-sm btn-primary"}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await mutate("", {
                  method: "PATCH",
                  body: { status: closed ? "open" : "closed", version: data.trip.version },
                });
                setBusy(false);
                if (ok) onToast(closed ? "Trip reopened for edits" : "Trip closed — the snapshot below is final");
              }}
            >
              {busy ? "Saving…" : closed ? "Reopen trip" : "Close the trip"}
            </button>
          ) : null}
        </div>
        {closed ? (
          <p className="tiny" style={{ marginTop: 10, color: "var(--warn)", fontWeight: 600 }}>
            Closed. Expenses and stops are locked; the admin can reopen if a bill turns up late.
          </p>
        ) : null}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Who pays whom</h2>
        {ledger.settlement.length === 0 ? (
          <p className="muted small">Nothing to settle — everyone is square.</p>
        ) : (
          <div className="list">
            {ledger.settlement.map((transfer) => (
              <div key={`${transfer.fromMemberId}-${transfer.toMemberId}`} className="item" style={{ alignItems: "center" }}>
                <div className="grow">
                  <strong>{transfer.fromName}</strong>
                  <span className="muted"> pays </span>
                  <strong>{transfer.toName}</strong>
                </div>
                <Money paise={transfer.paise} className="amount" currency={currency} />
              </div>
            ))}
          </div>
        )}
        <p className="tiny muted" style={{ marginTop: 12 }}>
          {ledger.settlement.length} transfers instead of up to{" "}
          {Math.max(ledger.people.filter((person) => person.netPaise !== 0).length - 1, 0)}. Balances sum to{" "}
          {formatPaise(ledger.people.reduce((sum, person) => sum + person.netPaise, 0), currency)}.
        </p>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 4 }}>Paid vs consumed</h2>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          The two numbers the settlement is derived from.
        </p>
        <div className="list stagger">
          {ledger.people.map((person) => (
            <div key={person.memberId} className="row-between" style={{ gap: 10 }}>
              <span className="small" style={{ fontWeight: 600 }}>
                {person.name}
              </span>
              <span className="row money tiny" style={{ gap: 12 }}>
                <span>paid {formatPaise(person.paidPaise, currency)}</span>
                <span className="muted">ate {formatPaise(person.consumedPaise, currency)}</span>
                <Money paise={person.netPaise} signed currency={currency} className={person.netPaise >= 0 ? "pos" : "neg"} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>By category</h2>
        {categoryItems.length ? <Bars items={categoryItems} currency={currency} /> : <p className="muted small">No expenses yet.</p>}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Day by day</h2>
        {dayItems.length ? <Bars items={dayItems} alt currency={currency} /> : <p className="muted small">No expenses yet.</p>}
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h2>Every expense</h2>
          <button type="button" className="btn btn-sm" onClick={exportCsv} disabled={ledger.expenses.length === 0}>
            Export CSV
          </button>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          {ledger.expenses.map((row) => (
            <div key={row.id} className="col">
              <div className="row-between">
                <span className="small" style={{ fontWeight: 600 }}>
                  {row.title}
                </span>
                <span className="money small">{formatPaise(row.totalPaise, currency)}</span>
              </div>
              <p className="tiny muted">
                {row.occurredOn} · {row.paidByName} paid · {row.participants.map((person) => person.name).join(", ")}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
