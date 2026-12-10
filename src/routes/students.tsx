import { createFileRoute } from "@tanstack/react-router";
import { StudentPortal } from "@/components/loans/student-portal";
export const Route = createFileRoute("/students")({
  head: () => ({ meta: [
    { title: "Student Request Portal | DaliNvest Financial Services" },
    { name: "description", content: "Submit and track private loan requests for BHOS Main Campus Dormitory students." },
    { property: "og:title", content: "Student Request Portal | DaliNvest Financial Services" },
    { property: "og:description", content: "Submit and track private loan requests for BHOS Main Campus Dormitory students." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: StudentPortal,
});