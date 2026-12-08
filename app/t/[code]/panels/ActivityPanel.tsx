"use client";

import type { Activity } from "@/lib/types";
import { Empty, Sheet } from "@/app/components/ui";

const stamp = (iso: string) =>
  new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Everything that happened on this trip, newest first. */
export default function ActivityPanel({
  rows,
  onClose,
}: {
  rows: Activity[];
  onClose: () => void;
}) {
  return (
    <Sheet open title="Trip activity" onClose={onClose}>
      {rows.length === 0 ? (
        <Empty icon="route" title="Nothing yet" body="Every edit, join and expense lands here." />
      ) : (
        <div className="stack activity-list">
          {rows.map((row) => (
            <div key={row.id} className="activity-row">
              <span className={`activity-dot kind-${row.kind}`} aria-hidden />
              <div className="grow">
                <p className="small" style={{ fontWeight: 650 }}>
                  {row.summary}
                </p>
                <p className="tiny muted">
                  {row.actorName} · {stamp(row.createdAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
