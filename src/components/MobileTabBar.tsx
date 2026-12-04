import { Download, Film, ImagePlus, SlidersHorizontal } from "lucide-react";

export type MobileTab = "media" | "preview" | "style" | "export";

interface MobileTabBarProps {
  activeTab: MobileTab;
  selectedCount: number;
  onTabChange: (tab: MobileTab) => void;
}

export function MobileTabBar({
  activeTab,
  selectedCount,
  onTabChange,
}: MobileTabBarProps) {
  const tabs: {
    id: MobileTab;
    label: string;
    icon: typeof ImagePlus;
  }[] = [
    { id: "media", label: `Media (${selectedCount})`, icon: ImagePlus },
    { id: "preview", label: "Preview", icon: Film },
    { id: "style", label: "Style", icon: SlidersHorizontal },
    { id: "export", label: "Export", icon: Download },
  ];

  return (
    <nav
      aria-label="Mobile studio navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-800/90 bg-[#0a0a0d]/95 backdrop-blur-md pb-safe md:hidden"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors active:scale-95 ${
                active ? "text-amber-400" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
