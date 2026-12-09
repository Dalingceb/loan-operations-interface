import { describe, expect, it } from "vitest";
import { loanPolicyError, STANDARD_LOAN } from "@/lib/lending-policy";

const standard = {
  annual_rate: 30,
  start_date: "2026-01-01",
  due_date: "2026-01-31",
  custom_terms: false,
  custom_terms_reason: "",
  student_residency_confirmed: true,
  bank_statement_reviewed: true,
};

describe("Lending policy", () => {
  it("sets the standard loan to 30 days maximum, 30% simple interest and 1% daily overdue interest", () => {
    expect(STANDARD_LOAN).toEqual({ maximumDays: 30, interestRate: 30, overdueDailyRate: 1 });
    expect(loanPolicyError(standard)).toBeNull();
  });
  it("requires Main Campus Dormitory student residence", () =>
    expect(loanPolicyError({ ...standard, student_residency_confirmed: false })).toMatch(
      "Main Campus Dormitory",
    ));
  it("requires a reviewed bank statement", () =>
    expect(loanPolicyError({ ...standard, bank_statement_reviewed: false })).toMatch(
      "bank statement",
    ));
  it("rejects standard terms longer than 30 days", () =>
    expect(loanPolicyError({ ...standard, due_date: "2026-02-01" })).toMatch("cannot exceed 30"));
  it("rejects a standard rate other than 30%", () =>
    expect(loanPolicyError({ ...standard, annual_rate: 25 })).toMatch("30% simple interest"));
  it("allows custom terms only with an explanation", () => {
    expect(
      loanPolicyError({ ...standard, annual_rate: 25, due_date: "2026-02-15", custom_terms: true }),
    ).toMatch("Explain");
    expect(
      loanPolicyError({
        ...standard,
        annual_rate: 25,
        due_date: "2026-02-15",
        custom_terms: true,
        custom_terms_reason: "Client requested a 45-day education loan.",
      }),
    ).toBeNull();
  });
});
