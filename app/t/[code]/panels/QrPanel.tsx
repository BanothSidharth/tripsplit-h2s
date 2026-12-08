"use client";

import { copyText } from "@/lib/clipboard";
import QrCode from "@/app/components/QrCode";
import Icon from "@/app/components/icons";
import { Sheet } from "@/app/components/ui";

/** The join link as something a phone camera can read. */
export default function QrPanel({
  url,
  code,
  onClose,
  onToast,
}: {
  url: string;
  code: string;
  onClose: () => void;
  onToast: (message: string | null) => void;
}) {
  return (
    <Sheet open title="Scan to join" onClose={onClose}>
      <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
        <QrCode value={url} />
        <p className="small" style={{ marginTop: 4 }}>
          Point a phone camera at this and the trip opens with the join screen.
        </p>
        <p className="tiny muted mono" style={{ wordBreak: "break-all" }}>
          {url}
        </p>
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              const ok = await copyText(url);
              onToast(ok ? "Invite link copied" : "Copy failed — select the link above");
            }}
          >
            <Icon name="copy" size={14} />
            Copy link
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>
        <p className="tiny muted">
          Join code <strong>{code}</strong> works without the link.
        </p>
      </div>
    </Sheet>
  );
}
