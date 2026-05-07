import { cn } from "@/lib/utils";

interface StatTileProps {
  label: string;
  value: string | number;
  unit?: string;
  highlight?: boolean;
  badge?: string;
}

export function StatTile({ label, value, unit, highlight, badge }: StatTileProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md border bg-card/60 p-5 backdrop-blur transition-all",
        highlight
          ? "border-accent-orange/60 shadow-[0_0_24px_-6px_var(--accent-orange)]"
          : "border-panel-border hover:border-accent-teal/60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </p>
        {badge && (
          <span className="rounded-sm border border-accent-orange/50 bg-accent-orange/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-accent-orange">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span
          className={cn(
            "font-mono text-3xl font-semibold tabular-nums",
            highlight ? "text-accent-orange" : "text-accent-teal",
          )}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </div>
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 h-px",
          highlight
            ? "bg-gradient-to-r from-transparent via-accent-orange to-transparent"
            : "bg-gradient-to-r from-transparent via-accent-teal/60 to-transparent",
        )}
      />
    </div>
  );
}
