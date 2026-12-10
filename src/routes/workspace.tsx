import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/workspace")({
  head: () => ({ meta: [
    { title: "Management Workspace | DaliNvest Financial Services" },
    { name: "description", content: "Private BHOS lending portfolio, cash flow and performance workspace." },
    { property: "og:title", content: "Management Workspace | DaliNvest Financial Services" },
    { property: "og:description", content: "Private BHOS lending portfolio, cash flow and performance workspace." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: Page,
});
function Page() { return <Dashboard view="overview" />; }