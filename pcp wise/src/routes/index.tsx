import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Header } from "@/components/wolf/Header";
import { MetallurgyTab } from "@/components/wolf/MetallurgyTab";
import { SizingTab } from "@/components/wolf/SizingTab";
import { IprTab } from "@/components/wolf/IprTab";
import { RodStringTab } from "@/components/wolf/RodStringTab";
import { SwellTab } from "@/components/wolf/SwellTab";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PCP-MDS: Progressive Cavity Pump Material & Design Selector" },
      {
        name: "description",
        content:
          "Academically rigorous decision-support tool for Progressive Cavity Pumps. Standards-backed material selection (API, ISO, NACE) and pump sizing for petroleum engineers.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="relative min-h-screen bg-background">
      <div className="scada-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative">
        <Header />
        <main className="mx-auto max-w-7xl px-6 py-8">
          <div className="mb-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              PCP-MDS // Decision Engine
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              Progressive Cavity Pump Material &amp; Design Selector
            </h2>
          </div>

          <Tabs defaultValue="metallurgy" className="w-full">
            <TabsList className="h-11 w-full justify-start gap-1 rounded-md border border-panel-border bg-card/40 p-1 md:w-auto">
              <TabsTrigger
                value="metallurgy"
                className="rounded-sm px-5 font-mono text-xs uppercase tracking-[0.16em] data-[state=active]:bg-accent-teal data-[state=active]:text-primary-foreground"
              >
                01 · Metallurgy
              </TabsTrigger>
              <TabsTrigger
                value="sizing"
                className="rounded-sm px-5 font-mono text-xs uppercase tracking-[0.16em] data-[state=active]:bg-accent-teal data-[state=active]:text-primary-foreground"
              >
                02 · Sizing Optimizer
              </TabsTrigger>
              <TabsTrigger
                value="ipr"
                className="rounded-sm px-5 font-mono text-xs uppercase tracking-[0.16em] data-[state=active]:bg-accent-teal data-[state=active]:text-primary-foreground"
              >
                03 · IPR Analysis
              </TabsTrigger>
              <TabsTrigger
                value="rodstring"
                className="rounded-sm px-5 font-mono text-xs uppercase tracking-[0.16em] data-[state=active]:bg-accent-teal data-[state=active]:text-primary-foreground"
              >
                04 · Rod Design
              </TabsTrigger>
              <TabsTrigger
                value="swell"
                className="rounded-sm px-5 font-mono text-xs uppercase tracking-[0.16em] data-[state=active]:bg-accent-teal data-[state=active]:text-primary-foreground"
              >
                05 · Swell &amp; Fit
              </TabsTrigger>
            </TabsList>

            <TabsContent value="metallurgy" className="mt-6">
              <MetallurgyTab />
            </TabsContent>
            <TabsContent value="sizing" className="mt-6">
              <SizingTab />
            </TabsContent>
            <TabsContent value="ipr" className="mt-6">
              <IprTab />
            </TabsContent>
            <TabsContent value="rodstring" className="mt-6">
              <RodStringTab />
            </TabsContent>
            <TabsContent value="swell" className="mt-6">
              <SwellTab />
            </TabsContent>
          </Tabs>

          <footer className="mt-10 space-y-2 border-t border-panel-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                PCP-MDS · Academic Engineering Decision-Support Prototype
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                References: ISO 15136-1 / API Std 11D2 · API Spec 11B · NACE MR0175 / ISO 15156
              </p>
            </div>
            <p className="font-mono text-[10px] leading-relaxed text-muted-foreground">
              This tool is an academic decision-support prototype. Final equipment selection must be
              validated by a qualified engineer, vendor data, manufacturer curves, and field operating
              conditions.
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
