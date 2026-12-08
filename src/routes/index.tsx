import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Portfolio Overview | DaliNvest Financial Services" },
      {
        name: "description",
        content: "Your lending portfolio, cash flow and loan performance in one place.",
      },
      { property: "og:title", content: "Portfolio Overview | DaliNvest Financial Services" },
      {
        property: "og:description",
        content: "Your lending portfolio, cash flow and loan performance in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page() {
  return <Dashboard view="overview" />;
}
