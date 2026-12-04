import { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/15 font-medium text-amber-200 transition-colors hover:bg-amber-400/25 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          compact ? "min-h-[40px] px-3 text-xs" : "min-h-[44px] px-4 text-sm"
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 font-medium text-zinc-100 transition-colors hover:bg-zinc-800 active:scale-[0.98] whitespace-nowrap shrink-0 ${
            compact ? "min-h-[40px] px-3 text-xs" : "min-h-[44px] px-4 text-sm"
          }`}
        >
          <Smartphone className="h-4 w-4 text-amber-400 shrink-0" />
          Add to Home
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Install VISHORA AI on iPhone"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-t-3xl border border-zinc-800 bg-[#0d0d11] p-6 pb-8 sm:rounded-2xl sm:pb-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden" />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-zinc-100">
                    Install VISHORA AI on iPhone
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    Use it full-screen right from your home screen.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-5 space-y-3 text-sm text-zinc-200">
                <li className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <Share className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>
                    Tap the <strong>Share</strong> icon in your Safari toolbar.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <Smartphone className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-amber-400 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
