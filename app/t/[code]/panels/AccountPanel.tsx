"use client";

import { useState } from "react";
import type { Member } from "@/lib/types";
import { Sheet } from "@/app/components/ui";

/**
 * Who you are on this device, plus the two ways out of that seat: take another one,
 * or forget this browser entirely.
 */
export default function AccountPanel({
  me,
  onClose,
  onSwitch,
  onLogout,
}: {
  me: Member | null;
  onClose: () => void;
  /** Resolves to an error message, or null when the switch worked. */
  onSwitch: (name: string, pin: string) => Promise<string | null>;
  onLogout: () => void;
}) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Sheet open title="You" onClose={onClose}>
      <div className="stack">
        <p className="small">
          Signed in as <strong>{me?.name}</strong>
          {me?.role === "admin" ? " · admin" : ""}
        </p>

        <div className="card" style={{ padding: 14 }}>
          <p className="eyebrow">Switch user</p>
          <p className="tiny muted" style={{ margin: "6px 0 10px" }}>
            Someone else on this device? Enter their name and PIN — you leave this seat and take theirs.
          </p>
          <div className="stack" style={{ gap: 8 }}>
            <input
              className="input"
              placeholder="Their name"
              aria-label="Name to switch to"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <input
              className="input"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              placeholder="Their 4-digit PIN"
              aria-label="PIN to switch to"
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !name.trim() || pin.length !== 4}
              onClick={async () => {
                setBusy(true);
                const error = await onSwitch(name.trim(), pin);
                setBusy(false);
                if (!error) onClose();
              }}
            >
              {busy ? "Switching…" : "Switch user"}
            </button>
          </div>
        </div>

        <button type="button" className="btn btn-block" onClick={onLogout}>
          Log out
        </button>
        <p className="tiny muted">
          Logging out forgets this browser&apos;s seat. Your name stays on the trip — come back with the same name
          and PIN.
        </p>
      </div>
    </Sheet>
  );
}
