import { describe, expect, it } from "vitest";
import { canReviewRequests, requestEstimate, requestSchema } from "@/lib/request-model";
import { workspaceMembers } from "@/lib/members";

const request = { full_name: "Student Example", student_id: "BHOS-123", room: "A12", phone: "+994501234567",
  amount: 100, duration_days: 30, purpose: "Study materials", repayment_plan: "Monthly family allowance",
  custom_terms: false, custom_terms_reason: "", disbursement_method: "cash",
  bhos_student_confirmed: true, dorm_residency_confirmed: true, statement_path: "user/statement.pdf" };
describe("BHOS loan requests", () => {
  it("requires BHOS student status", () => expect(requestSchema.safeParse({ ...request, bhos_student_confirmed: false }).success).toBe(false));
  it("requires Main Campus Dormitory residence", () => expect(requestSchema.safeParse({ ...request, dorm_residency_confirmed: false }).success).toBe(false));
  it("limits standard requests to 30 days", () => {
    expect(requestSchema.safeParse(request).success).toBe(true);
    expect(requestSchema.safeParse({ ...request, duration_days: 31 }).success).toBe(false);
  });
  it("allows explained custom terms", () => {
    expect(requestSchema.safeParse({ ...request, duration_days: 60, custom_terms: true, custom_terms_reason: "Repay after scholarship" }).success).toBe(true);
    expect(requestSchema.safeParse({ ...request, custom_terms: true }).success).toBe(false);
  });
  it("quotes 30 percent simple interest", () => expect(requestEstimate(100)).toBe(130));
  it("assigns manager authority to Brilliance, not Dalingcebo", () => {
    expect(workspaceMembers.owner).toEqual({ name: "Brilliance Dlamini", title: "Loan Manager" });
    expect(workspaceMembers.partner).toEqual({ name: "Dalingcebo Dlamini", title: "Partner" });
    expect(canReviewRequests("owner")).toBe(true);
    expect(canReviewRequests("partner")).toBe(false);
    expect(canReviewRequests(null)).toBe(false);
  });
});