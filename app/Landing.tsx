"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { formatPaise } from "@/lib/money";
import { Field } from "./components/ui";
import ThemeToggle from "./components/ThemeToggle";
import Tilt from "./components/Tilt";

function isoDay(offset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + offset);
  return now.toISOString().slice(0, 10);
}

const PREVIEW_PEOPLE = [
  { name: "Aman", initials: "A", paise: 1_510_832, tone: "" },
  { name: "Riya", initials: "R", paise: 140_834, tone: "alt-1" },
  { name: "Karan", initials: "K", paise: 50_834, tone: "alt-2" },
  { name: "Neha", initials: "N", paise: -1_702_500, tone: "alt-4" },
];

export default function Landing() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tripName, setTripName] = useState("Goa with the gang");
  const [origin, setOrigin] = useState("Bengaluru");
  const [destination, setDestination] = useState("Goa");
  const [startDay, setStartDay] = useState("");
  const [endDay, setEndDay] = useState("");
  const [adminName, setAdminName] = useState("");
  const [currency, setCurrency] = useState("INR");

  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");

  useEffect(() => {
    setStartDay(isoDay(7));
    setEndDay(isoDay(12));
  }, []);

  async function createTrip(event: React.FormEvent) {
    event.preventDefault();
    setBusy("create");
    setError(null);
    try {
      const result = await api<{ code: string }>("/api/trips", {
        method: "POST",
        body: { name: tripName, origin, destination, startDay, endDay, adminName, currency },
      });
      router.push(`/t/${result.code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the trip");
      setBusy(null);
    }
  }

  async function joinTrip(event: React.FormEvent) {
    event.preventDefault();
    setBusy("join");
    setError(null);
    try {
      const code = joinCode.trim().toUpperCase();
      const result = await api<{ code: string }>(`/api/trips/${code}/join`, {
        method: "POST",
        body: { name: joinName },
      });
      router.push(`/t/${result.code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not join that trip");
      setBusy(null);
    }
  }

  async function openDemo() {
    setBusy("demo");
    setError(null);
    try {
      const result = await api<{ code: string }>("/api/demo", { method: "POST" });
      router.push(`/t/${result.code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the demo trip");
      setBusy(null);
    }
  }

  return (
    <main className="wrap wrap-wide">
      <div className="row-between" style={{ marginBottom: 20 }}>
        <span className="wordmark">
          Trip<em>Split</em>
        </span>
        <div className="row" style={{ gap: 8 }}>
          <ThemeToggle />
        </div>
      </div>

      <section className="hero">
        <div className="hero-copy rise">
          <p className="hero-eyebrow">Group trips, honestly settled</p>
          <h1>
            <span className="reveal">
              <span>Multi-stop trips.</span>
            </span>
            <span className="reveal">
              <span className="title-accent">Honest money.</span>
            </span>
          </h1>
          <p className="hero-sub">
            Route the whole journey stop by stop, let people join and leave halfway, and close the trip
            with a settlement that balances to the paisa. No spreadsheets, no group-chat archaeology.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#start">
              Start a trip
            </a>
            <a className="btn" href="#join">
              Join with a code
            </a>
          </div>
          <div className="stat-row">
            <div className="stat">
              <b>₹0.00</b>
              <span>lost to rounding</span>
            </div>
            <div className="stat">
              <b>n − 1</b>
              <span>transfers, max</span>
            </div>
            <div className="stat">
              <b>1 name</b>
              <span>to join, no signup</span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <Tilt strength={3} className="tilt-sm">
            <div className="preview-card">
              <div className="preview-top">
                <div>
                  <p className="eyebrow" style={{ fontSize: 9.5 }}>
                    Trip closed
                  </p>
                  <p style={{ fontFamily: "var(--font-display)", fontSize: 21, letterSpacing: "-0.03em" }}>
                    Rajasthan Trip
                  </p>
                  <p className="preview-route">Delhi → Jaipur → Ajmer → Pushkar → Udaipur</p>
                </div>
                <span className="avatar alt-3" aria-hidden>
                  4
                </span>
              </div>

              <div className="preview-people">
                {PREVIEW_PEOPLE.map((person) => (
                  <div className="preview-person" key={person.name}>
                    <span className={`avatar ${person.tone}`} aria-hidden>
                      {person.initials}
                    </span>
                    <span style={{ fontWeight: 700 }}>{person.name}</span>
                    <b className={person.paise >= 0 ? "pos" : "neg"}>
                      {person.paise >= 0 ? "+" : "−"}
                      {formatPaise(Math.abs(person.paise))}
                    </b>
                  </div>
                ))}
              </div>

              <div className="divider" style={{ margin: "14px 0 12px" }} />
              <div className="row-between">
                <span className="tiny muted">Settles in 3 transfers</span>
                <span className="badge badge-accent">₹0 drift</span>
              </div>
            </div>
          </Tilt>
        </div>
      </section>

      {error ? (
        <div
          className="card"
          role="alert"
          style={{ marginTop: 18, borderColor: "color-mix(in srgb, var(--warn) 45%, transparent)" }}
        >
          <p className="small" style={{ color: "var(--warn)", fontWeight: 700 }}>
            {error}
          </p>
        </div>
      ) : null}

      <div className="grid-2 stagger" style={{ marginTop: 30 }}>
        <section className="card" id="start" style={{ scrollMarginTop: 20 }}>
          <p className="eyebrow">New trip</p>
          <h2 style={{ margin: "8px 0 4px" }}>Start a trip</h2>
          <p className="small muted" style={{ marginBottom: 18 }}>
            You become the admin. Everything after this is one link.
          </p>
          <form className="stack" onSubmit={createTrip}>
            <Field label="Trip name" htmlFor="trip-name">
              <input
                id="trip-name"
                className="input"
                value={tripName}
                onChange={(event) => setTripName(event.target.value)}
                maxLength={60}
                required
              />
            </Field>
            <div className="row" style={{ gap: 10 }}>
              <Field label="From" htmlFor="origin">
                <input
                  id="origin"
                  className="input"
                  value={origin}
                  onChange={(event) => setOrigin(event.target.value)}
                  required
                />
              </Field>
              <Field label="To" htmlFor="destination">
                <input
                  id="destination"
                  className="input"
                  value={destination}
                  onChange={(event) => setDestination(event.target.value)}
                  required
                />
              </Field>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <Field label="Start" htmlFor="start-day">
                <input
                  id="start-day"
                  className="input"
                  type="date"
                  value={startDay}
                  onChange={(event) => setStartDay(event.target.value)}
                  required
                />
              </Field>
              <Field label="End" htmlFor="end-day">
                <input
                  id="end-day"
                  className="input"
                  type="date"
                  value={endDay}
                  onChange={(event) => setEndDay(event.target.value)}
                  min={startDay}
                  required
                />
              </Field>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <Field label="Your name" htmlFor="admin-name">
                <input
                  id="admin-name"
                  className="input"
                  value={adminName}
                  onChange={(event) => setAdminName(event.target.value)}
                  placeholder="Aman"
                  required
                />
              </Field>
              <div style={{ maxWidth: 132 }}>
                <Field label="Currency" htmlFor="currency">
                  <select
                    id="currency"
                    className="select"
                    value={currency}
                    onChange={(event) => setCurrency(event.target.value)}
                  >
                    {["INR", "USD", "EUR", "GBP", "AED", "SGD"].map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy !== null}>
              {busy === "create" ? "Creating…" : "Create trip"}
            </button>
          </form>

          <div className="demo-row">
            <p>
              <strong style={{ color: "var(--ink)" }}>No time to type?</strong>
              <br />
              Open the Rajasthan worked example from the brief.
            </p>
            <button type="button" className="link-btn" onClick={openDemo} disabled={busy !== null}>
              {busy === "demo" ? "Opening…" : "Try the demo trip →"}
            </button>
          </div>
        </section>

        <section className="card" id="join" style={{ scrollMarginTop: 20 }}>
          <p className="eyebrow">Invitation</p>
          <h2 style={{ margin: "8px 0 4px" }}>Join a trip</h2>
          <p className="small muted" style={{ marginBottom: 18 }}>
            Got a link or a code? You are in after one name — no signup, no email.
          </p>
          <form className="stack" onSubmit={joinTrip}>
            <Field label="Join code" htmlFor="join-code" hint="Six characters, from the link you were sent.">
              <input
                id="join-code"
                className="input"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                placeholder="RAJSTN"
                maxLength={8}
                style={{ letterSpacing: "0.2em", fontWeight: 800 }}
                required
              />
            </Field>
            <Field label="Your name" htmlFor="join-name">
              <input
                id="join-name"
                className="input"
                value={joinName}
                onChange={(event) => setJoinName(event.target.value)}
                placeholder="Neha"
                required
              />
            </Field>
            <button className="btn btn-block" type="submit" disabled={busy !== null}>
              {busy === "join" ? "Joining…" : "Join trip"}
            </button>
          </form>
          <div className="divider" style={{ margin: "18px 0" }} />
          <p className="tiny muted">
            Joining records today&apos;s date. You are only charged for expenses from today onwards — the admin
            can still add you to something earlier.
          </p>
        </section>
      </div>

      <p className="footer-note">
        Every rupee is integer paise, computed by deterministic code, then dressed up as currency.
      </p>
    </main>
  );
}
