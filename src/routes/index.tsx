import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/loans/dashboard";
import { StudentPortal } from "@/components/loans/student-portal";
import { usePortfolio } from "@/components/loans/portfolio";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Student Loans | DaliNvest Financial Services" },
      {
        name: "description",
        content: "Student loan requests for BHOS Main Campus Dormitory residents.",
      },
      { property: "og:title", content: "Student Loans | DaliNvest Financial Services" },
      {
        property: "og:description",
        content: "Student loan requests for BHOS Main Campus Dormitory residents.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page() {
  const { role } = usePortfolio();
  return role ? <Dashboard view="overview" /> : <StudentPortal />;
}
