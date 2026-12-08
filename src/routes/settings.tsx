import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Workspace Settings | DaliNvest Financial Services" },
      { name: "description", content: "Manage your lending workspace preferences and account." },
      { property: "og:title", content: "Workspace Settings | DaliNvest Financial Services" },
      {
        property: "og:description",
        content: "Manage your lending workspace preferences and account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page() {
  return <Dashboard view="settings" />;
}
