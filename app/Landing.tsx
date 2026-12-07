"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Field } from "./components/ui";
import ThemeToggle from "./components/ThemeToggle";

function isoDay(offset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + offset);
  return now.toISOString().slice(0, 10);
}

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
      <header className="hero rise">
        <div className="hero-top">
          <p className="hero-eyebrow">TripSplit</p>
          <ThemeToggle />
        </div>
        <h1>
          <span className="reveal">
            <span>Multi-stop trips.</span>
          </span>
          <span className="reveal">
            <span className="title-accent">Honest money.</span>
          </span>
        </h1>
        <p className="muted" style={{ maxWidth: 560 }}>
          Plan the route stop by stop, let people join and leave halfway, and close the trip with a
          settlement that balances to the paisa. No spreadsheets, no group-chat archaeology.
        </p>
        <div className="stat-row">
          <div className="stat">
            <b>₹0.00</b>
            <span>lost to rounding</span>
          </div>
          <div className="stat">
            <b>≤ n − 1</b>
            <span>transfers to settle</span>
          </div>
          <div className="stat">
            <b>1 name</b>
            <span>to join, no signup</span>
          </div>
        </div>
      </header>

      {error ? (
        <div className="card" style={{ borderColor: "#e6c4b1", background: "var(--warn-soft)" }}>
          <p className="small" style={{ color: "var(--warn)", fontWeight: 600 }}>
            {error}
          </p>
        </div>
      ) : null}

      <div className="grid-2 stagger">
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Start a trip</h2>
          <p className="small muted" style={{ marginBottom: 14 }}>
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
              <div style={{ maxWidth: 128 }}>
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
            <button className="btn btn-primary" type="submit" disabled={busy !== null}>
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

        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Join a trip</h2>
          <p className="small muted" style={{ marginBottom: 14 }}>
            Got a link or a code? You are in after one name — no signup, no email.
          </p>
          <form className="stack" onSubmit={joinTrip}>
            <Field label="Join code" htmlFor="join-code" hint="Six characters, from the link you were sent.">
              <input
                id="join-code"
                className="input code-pill"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                placeholder="RAJSTN"
                maxLength={8}
                style={{ letterSpacing: "0.14em", fontSize: 20 }}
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
            <button className="btn" type="submit" disabled={busy !== null}>
              {busy === "join" ? "Joining…" : "Join trip"}
            </button>
          </form>
          <div className="divider" style={{ margin: "16px 0" }} />
          <p className="tiny muted">
            Joining records today&apos;s date. You will only be charged for expenses from today onwards —
            the admin can still add you to something earlier.
          </p>
        </section>
      </div>

      <p className="footer-note">
        Everything is calculated in integer paise by deterministic code, then shown as rupees.
      </p>
    </main>
  );
}
