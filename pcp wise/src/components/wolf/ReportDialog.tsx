import ReactMarkdown from "react-markdown";

// Strip markdown pipe tables — we render structured tables via the `prepend` slot instead.
function stripMarkdownTables(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1] ?? "";
    const isTableHeader = /^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(next);
    if (isTableHeader) {
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) i++;
      continue;
    }
    out.push(line);
    i++;
  }
  return out.join("\n");
}
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  markdown: string;
  prepend?: React.ReactNode;
}

export function ReportDialog({ open, onOpenChange, title, markdown, prepend }: ReportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border-panel-border bg-card">
        <DialogHeader>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-accent-teal">
            AI Engineering Advisory
          </p>
          <DialogTitle className="text-xl">{title ?? "PCP Engineering Report"}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70vh] pr-4">
          <article className="wolf-report space-y-3 text-sm leading-relaxed text-foreground">
            {prepend}
            <ReactMarkdown
              components={{
                h1: (p) => <h1 className="mt-4 font-mono text-lg uppercase tracking-wider text-accent-teal" {...p} />,
                h2: (p) => <h2 className="mt-4 font-mono text-sm uppercase tracking-wider text-accent-orange" {...p} />,
                h3: (p) => <h3 className="mt-3 font-mono text-xs uppercase tracking-wider text-accent-teal" {...p} />,
                p: (p) => <p className="text-sm text-muted-foreground" {...p} />,
                ul: (p) => <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
                ol: (p) => <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
                strong: (p) => <strong className="text-foreground" {...p} />,
                code: (p) => <code className="rounded bg-background/60 px-1 py-0.5 font-mono text-xs text-accent-teal" {...p} />,
              }}
            >
              {stripMarkdownTables(markdown)}
            </ReactMarkdown>
          </article>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
