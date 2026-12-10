import { describe, expect, it } from "vitest";
import {
  PURPOSES,
  REPAYMENT_SOURCES,
  accountNumberError,
  canReviewRequests,
  dueDateFrom,
  loanPurposeFor,
  requestEstimate,
  requestSchema,
  reviewFlags,
} from "@/lib/request-model";
import { workspaceMembers } from "@/lib/members";

const request = {
  full_name: "Student Example",
  student_id: "BHOS-123",
  room: "A12",
  phone: "+994501234567",
  amount: 100,
  duration_days: 30,
  purpose: "Books & study materials",
  repayment_plan: "Family support",
  custom_terms: false,
  custom_terms_reason: "",
  disbursement_method: "cash",
  bank_name: "",
  account_holder: "",
  account_number: "",
  bhos_student_confirmed: true,
  dorm_residency_confirmed: true,
  terms_accepted: true,
  statement_path: "user/statement.pdf",
};
// Official ISO 13616 example for Azerbaijan.
const VALID_AZ_IBAN = "AZ21NABZ00000000137010001944";
const wire = {
  ...request,
  disbursement_method: "wire_transfer",
  bank_name: "Kapital Bank",
  account_holder: "Student Example",
  account_number: VALID_AZ_IBAN,
};
const issuePaths = (input: unknown) => {
  const result = requestSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path[0]);
};

describe("BHOS loan requests", () => {
  it("requires BHOS student status", () =>
    expect(requestSchema.safeParse({ ...request, bhos_student_confirmed: false }).success).toBe(
      false,
    ));
  it("requires Main Campus Dormitory residence and dorm group membership", () =>
    expect(requestSchema.safeParse({ ...request, dorm_residency_confirmed: false }).success).toBe(
      false,
    ));
  it("requires the terms to be accepted", () =>
    expect(issuePaths({ ...request, terms_accepted: false })).toContain("terms_accepted"));
  it("limits standard requests to 30 days", () => {
    expect(requestSchema.safeParse(request).success).toBe(true);
    expect(issuePaths({ ...request, duration_days: 31 })).toContain("duration_days");
  });
  it("allows explained custom terms", () => {
    expect(
      requestSchema.safeParse({
        ...request,
        duration_days: 60,
        custom_terms: true,
        custom_terms_reason: "Repay after scholarship",
      }).success,
    ).toBe(true);
    expect(requestSchema.safeParse({ ...request, custom_terms: true }).success).toBe(false);
  });
  it("quotes 30 percent simple interest and a due date", () => {
    expect(requestEstimate(100)).toBe(130);
    expect(dueDateFrom("2026-12-11", 30)).toBe("2027-01-10");
  });
  it("assigns manager authority to Brilliance, not Dalingcebo", () => {
    expect(workspaceMembers.owner).toEqual({ name: "Brilliance Dlamini", title: "Loan Manager" });
    expect(workspaceMembers.partner).toEqual({ name: "Dalingcebo Dlamini", title: "Partner" });
    expect(canReviewRequests("owner")).toBe(true);
    expect(canReviewRequests("partner")).toBe(false);
    expect(canReviewRequests(null)).toBe(false);
  });
});

describe("Purpose and repayment dropdowns", () => {
  it("accepts every listed option", () => {
    for (const purpose of PURPOSES)
      expect(requestSchema.safeParse({ ...request, purpose }).success).toBe(true);
    for (const repayment_plan of REPAYMENT_SOURCES)
      expect(requestSchema.safeParse({ ...request, repayment_plan }).success).toBe(true);
  });
  it("rejects free text so students never have to disclose personal circumstances", () => {
    expect(issuePaths({ ...request, purpose: "My mother is ill" })).toContain("purpose");
    expect(issuePaths({ ...request, repayment_plan: "I will ask my uncle" })).toContain(
      "repayment_plan",
    );
  });
  it("offers no health or family purposes", () =>
    expect(PURPOSES.join(" ")).not.toMatch(/medical|health|hospital|family|rent debt/i));
  it("keeps every option long enough for the database length check", () =>
    expect([...PURPOSES, ...REPAYMENT_SOURCES].every((o) => o.length >= 5)).toBe(true));
  it("maps purposes onto the ledger's own list", () => {
    expect(loanPurposeFor("Tuition & university fees")).toBe("Education");
    expect(loanPurposeFor("Business or side project")).toBe("Business");
    expect(loanPurposeFor("Other")).toBe("Other");
    expect(loanPurposeFor("Food & groceries")).toBe("Personal");
  });
});

describe("Wire transfer details", () => {
  it("accepts a complete wire request and normalises the account number", () => {
    const parsed = requestSchema.safeParse({
      ...wire,
      account_number: "az21 nabz 0000 0000 1370 1000 1944",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.account_number).toBe(VALID_AZ_IBAN);
  });
  it("requires bank name, account holder and account number", () => {
    expect(issuePaths({ ...wire, bank_name: "" })).toContain("bank_name");
    expect(issuePaths({ ...wire, account_holder: " " })).toContain("account_holder");
    expect(issuePaths({ ...wire, account_number: "" })).toContain("account_number");
  });
  it("does not ask cash requests for bank details", () =>
    expect(requestSchema.safeParse(request).success).toBe(true));
  it("rejects an Azerbaijani IBAN with a typo or the wrong length", () => {
    expect(accountNumberError(VALID_AZ_IBAN)).toBeNull();
    expect(accountNumberError("AZ21NABZ00000000137010001945")).not.toBeNull();
    expect(accountNumberError("AZ21NABZ0000000013701000194")).not.toBeNull();
  });
  it("accepts an international account number and rejects junk", () => {
    expect(accountNumberError("GB29 NWBK 6016 1331 9268 19")).toBeNull();
    expect(accountNumberError("1234567890")).toBeNull();
    expect(accountNumberError("12345")).not.toBeNull();
    expect(accountNumberError("not an account!")).not.toBeNull();
  });
});

describe("Manager review flags", () => {
  const row = (over: Partial<Parameters<typeof reviewFlags>[0]>) => ({
    id: "1",
    user_id: "u1",
    student_id: "S-1",
    phone: "+994 50 123 45 67",
    full_name: "Student Example",
    account_holder: "",
    disbursement_method: "cash",
    ...over,
  });
  it("is quiet for a clean application", () =>
    expect(
      reviewFlags(row({}), [
        row({}),
        row({ id: "2", user_id: "u2", student_id: "S-2", phone: "+994 55 000 00 00" }),
      ]),
    ).toEqual([]));
  it("flags an account holder who is not the applicant", () =>
    expect(
      reviewFlags(
        row({ disbursement_method: "wire_transfer", account_holder: "Someone Else" }),
        [],
      ),
    ).toHaveLength(1));
  it("ignores spacing and case when comparing names", () =>
    expect(
      reviewFlags(
        row({ disbursement_method: "wire_transfer", account_holder: "  student   EXAMPLE " }),
        [],
      ),
    ).toEqual([]));
  it("flags a student number or phone reused by another account", () => {
    const other = row({ id: "2", user_id: "u2" });
    expect(reviewFlags(row({}), [row({}), other])).toHaveLength(2);
  });
  it("does not flag the same person's earlier requests", () => {
    const earlier = row({ id: "2" });
    expect(reviewFlags(row({}), [row({}), earlier])).toEqual([]);
  });
});
