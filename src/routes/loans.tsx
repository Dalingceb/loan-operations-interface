import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/loans")({
  head: () => ({
    meta: [
      { title: "Loan Management | DaliNvest Financial Services" },
      {
        name: "description",
        content: "Manage disbursements, outstanding balances and loan terms.",
      },
      { property: "og:title", content: "Loan Management | DaliNvest Financial Services" },
      {
        property: "og:description",
        content: "Manage disbursements, outstanding balances and loan terms.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page() {
  return <Dashboard view="loans" />;
}
