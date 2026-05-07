import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface AssumptionsBoxProps {
  title?: string;
  items: string[];
  equations?: string[];
  references?: string[];
  defaultOpen?: boolean;
}

export function AssumptionsBox({
  title = "Assumptions & Equations",
  items,
  equations,
  references,
  defaultOpen = false,
}: AssumptionsBoxProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-md border border-panel-border bg-background/60">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-accent-teal">
          <Info className="h-3.5 w-3.5" />
          {title}
        </span>
        <ChevronDown
          className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="space-y-3 border-t border-panel-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          {equations && equations.length > 0 && (
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-accent-orange">
                Equations
              </p>
              <ul className="space-y-1 font-mono text-[11px] text-foreground/80">
                {equations.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-accent-orange">
              Assumptions
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {items.map((it, i) => (
                <li key={i}>{it}</li>
              ))}
            </ul>
          </div>
          {references && references.length > 0 && (
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-accent-orange">
                Standards & References
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {references.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
