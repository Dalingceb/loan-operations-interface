import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
export const Route = createFileRoute("/applications")({
  head: () => ({ meta: [
    { title: "Application Review | DaliNvest Financial Services" },
    { name: "description", content: "Review private BHOS student loan applications and eligibility evidence." },
    { property: "og:title", content: "Application Review | DaliNvest Financial Services" },
    { property: "og:description", content: "Review private BHOS student loan applications and eligibility evidence." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: Page,
});
function Page() { return <Dashboard view="applications" />; }