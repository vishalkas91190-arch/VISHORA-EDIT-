interface TopBarProps {
  hasMedia: boolean;
  hasSelected: boolean;
  isExporting: boolean;
  onAddMediaClick: () => void;
  onExportClick: () => void;
}

export function TopBar({
  hasMedia,
  hasSelected,
  isExporting,
  onAddMediaClick,
  onExportClick,
}: TopBarProps) {
  return (
    <header className="md:sticky md:top-0 z-30 border-b border-zinc-800/80 bg-[#070709]/95 backdrop-blur-md pt-safe">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3 sm:px-6 md:py-4">
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
        >
          VISHORA AI
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
          <a
            href="#upload"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            Upload
          </a>
          <a
            href="#curation"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            Curation
          </a>
          <a
            href="#preview"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            Preview
          </a>
          <a
            href="#export"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            Export
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          {hasMedia && hasSelected ? (
            <button
              type="button"
              onClick={onExportClick}
              disabled={isExporting}
              className="min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070709]"
            >
              {isExporting ? "Rendering..." : "Export Video"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onAddMediaClick}
              className="min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070709]"
            >
              Add Media
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
