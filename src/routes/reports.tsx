import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/reports")({
  head: () => ({
    meta: [
      { title: "Financial Reports | DaliNvest Financial Services" },
      {
        name: "description",
        content: "Review loan portfolio financials, collections and overdue exposure.",
      },
      { property: "og:title", content: "Financial Reports | DaliNvest Financial Services" },
      {
        property: "og:description",
        content: "Review loan portfolio financials, collections and overdue exposure.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page() {
  return <Dashboard view="reports" />;
}
