import React, { useEffect, useState } from "react";
import { QrCode, X } from "lucide-react";
import QRCode from "../common/qr/QRCode";

interface CreatorQrButtonProps {
  url: string;
  label: string;
  title: string;
}

export default function CreatorQrButton({ url, label, title }: CreatorQrButtonProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={title}
        aria-label={title}
        className="size-10 rounded-lg bg-[oklch(0.24_0_0)] light:bg-slate-200 hover:bg-[oklch(0.30_0_0)] text-white light:text-slate-900 inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        <QrCode className="size-5" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="relative max-w-sm w-full rounded-2xl bg-[oklch(0.18_0_0)] light:bg-white p-6 shadow-2xl text-center space-y-4">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="absolute top-3 right-3 size-8 rounded-lg bg-[oklch(0.24_0_0)] light:bg-slate-100 hover:bg-[oklch(0.30_0_0)] text-white light:text-slate-800 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <div className="text-sm font-bold text-white light:text-slate-900">{label}</div>

            <div className="flex justify-center">
              <QRCode
                value={url}
                size={230}
                plateRadius={18}
                qrStyle="liquid"
                theme="brand"
                logo="UNVIDark"
              />
            </div>

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#009080] hover:underline"
            >
              <span>{url}</span>
              <span>↗</span>
            </a>
          </div>
        </div>
      )}
    </>
  );
}
