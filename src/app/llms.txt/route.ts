import { buildLlmsTxt } from "@/lib/agent-docs";

// /llms.txt (llmstxt.org): sitenin yapay zekâ ajanları için Markdown özeti.
export const dynamic = "force-static";

export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
