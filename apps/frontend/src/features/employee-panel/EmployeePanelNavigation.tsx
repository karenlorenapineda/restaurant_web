import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/controls";
import { useLocale } from "../../i18n";
import { TabButton } from "./shared";

const navigationLabel = {
  en: "Panel menu",
  es: "Menú del panel",
  pt: "Menu do painel",
};

export function EmployeePanelNavigation<Tab extends string>({
  sessionLabel,
  name,
  role,
  activeTab,
  tabs,
  onSelect,
  children,
}: {
  sessionLabel: ReactNode;
  name: string;
  role: ReactNode;
  activeTab: Tab;
  tabs: { id: Tab; label: string }[];
  onSelect: (tab: Tab) => void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const contentId = useId();
  const label = navigationLabel[useLocale()];
  const activeLabel = tabs.find((tab) => tab.id === activeTab)?.label;

  return (
    <aside className="rounded-md border border-[#e8b45f]/25 bg-[linear-gradient(180deg,#333333_0%,#242424_100%)] p-4 shadow-2xl shadow-black/35 lg:sticky lg:top-28 lg:self-start lg:p-6">
      <Button
        ref={trigger}
        variant="secondary"
        className="w-full justify-between gap-3 text-left lg:hidden"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded((open) => !open)}
      >
        <span>
          {label}
          {activeLabel && (
            <span className="ml-2 text-[#e8b45f]">{activeLabel}</span>
          )}
        </span>
        <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
      </Button>
      <div
        id={contentId}
        className={expanded ? "mt-4 lg:mt-0" : "hidden lg:block"}
      >
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e8b45f]">
          {sessionLabel}
        </p>
        <h1 className="mt-3 whitespace-normal break-normal font-display text-[1.7rem] font-bold leading-tight tracking-[0.015em] text-white xl:text-3xl">
          {name}
        </h1>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-[#e8b45f]">
          {role}
        </p>
        <nav className="mt-6 grid gap-2" aria-label={label}>
          {tabs.map(({ id, label: tabLabel }) => (
            <TabButton
              key={id}
              active={id === activeTab}
              label={tabLabel}
              onClick={() => {
                onSelect(id);
                if (expanded) {
                  setExpanded(false);
                  trigger.current?.focus();
                }
              }}
            />
          ))}
        </nav>
        {children}
      </div>
    </aside>
  );
}
