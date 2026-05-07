import { supabase } from "@/integrations/supabase/client";

export type ReportKind = "metallurgy" | "sizing" | "rodstring" | "swell";

export async function generateEngineeringReport(args: {
  wellName: string;
  currentDate: string;
  inputs: Record<string, unknown>;
  results: Record<string, unknown>;
  kind?: ReportKind;
}): Promise<string> {
  const { data, error } = await supabase.functions.invoke("generate-report", {
    body: {
      kind: args.kind ?? "metallurgy",
      wellName: args.wellName,
      currentDate: args.currentDate,
      inputs: args.inputs,
      results: args.results,
    },
  });

  if (error) {
    // supabase.functions.invoke surfaces non-2xx as FunctionsHttpError.
    // Try to read the JSON body for a useful message.
    let msg = error.message || "AI report generation failed";
    try {
      const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
      if (ctx && typeof ctx.json === "function") {
        const body = (await ctx.json()) as { error?: string };
        if (body?.error) msg = body.error;
      }
    } catch {
      /* ignore parse errors */
    }
    throw new Error(msg);
  }

  const md = (data as { markdown?: string } | null)?.markdown;
  if (!md) throw new Error("Empty report returned from AI service.");
  return md;
}
