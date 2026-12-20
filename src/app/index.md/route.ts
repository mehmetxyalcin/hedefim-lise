import { buildHomeMarkdown } from "@/lib/agent-docs";
import { getFooterSettings } from "@/lib/site-settings";

// Ana sayfanın Markdown hâli. Doğrudan /index.md ile, ya da "/" isteği
// Accept: text/markdown taşıdığında proxy'nin rewrite'ıyla sunulur.
export const revalidate = 3600;

export async function GET() {
  const footer = await getFooterSettings();
  return new Response(buildHomeMarkdown(footer), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
    },
  });
}
