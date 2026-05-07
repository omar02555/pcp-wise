export function Header() {
  return (
    <header className="border-b border-panel-border bg-card/40 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="relative grid h-10 w-10 place-items-center rounded-md border border-accent-teal/50 bg-background shadow-[0_0_18px_-4px_var(--accent-teal)]">
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-accent-teal" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 4l3 6h3l3-3 3 3h3l3-6-4 2-2-2H9L7 6 3 4z" />
              <path d="M6 10v7l4 3h4l4-3v-7" />
              <circle cx="9.5" cy="13.5" r="1" fill="currentColor" />
              <circle cx="14.5" cy="13.5" r="1" fill="currentColor" />
            </svg>
          </div>
          <div>
            <h1 className="font-mono text-lg font-bold tracking-[0.2em] text-foreground">
              PCP<span className="text-accent-teal">-</span>MDS
            </h1>
            <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              Material &amp; Design Selector
            </p>
          </div>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-2 rounded-sm border border-accent-teal/40 bg-accent-teal/10 px-3 py-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-teal opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-teal" />
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-teal">
              System Online
            </span>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            v1.0 · Decision Engine
          </div>
        </div>
      </div>
    </header>
  );
}
