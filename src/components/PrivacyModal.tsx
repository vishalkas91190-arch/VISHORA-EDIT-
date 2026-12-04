import { useEffect } from "react";
import { ShieldCheck, X } from "lucide-react";

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="VISHORA AI Privacy Policy"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl border border-zinc-800 bg-[#0d0d11] p-6 pb-8 sm:rounded-2xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-amber-400 shrink-0" />
            <h3 className="font-display text-lg font-semibold text-zinc-100">
              VISHORA AI Privacy Policy
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy policy"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
          <p>
            <strong>On-Device Processing:</strong> Your original photos, video clips,
            audio tracks, and exported videos stay inside your device memory and are
            never stored on our servers.
          </p>
          <p>
            <strong>AI Curation (Optional):</strong> Only when you tap{" "}
            <em>Pick Best Shots</em>, lightweight compressed thumbnails are sent
            temporarily for automated quality scoring and sequence ordering, then
            immediately discarded without logging or retention.
          </p>
          <p>
            <strong>No Tracking or Accounts:</strong> VISHORA AI does not require login,
            collect personal profiles, or sell user media.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 min-h-[44px] w-full rounded-xl bg-amber-400 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
        >
          Close
        </button>
      </div>
    </div>
  );
}
