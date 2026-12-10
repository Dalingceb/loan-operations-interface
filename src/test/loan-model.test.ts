import { describe, it, expect } from "vitest";
import {
  agreedTotal,
  totalDue,
  overdueInterest,
  balance,
  loanStatus,
  validPayment,
  type Loan,
  type Repayment,
} from "@/lib/loan-model";

const loan: Loan = {
  id: "1",
  borrower: "Test Student",
  email: "",
  principal: 10000,
  annual_rate: 30,
  term_months: 1,
  start_date: "2026-01-01",
  due_date: "2026-01-31",
  purpose: "Education",
  overdue_rate: 1,
  overdue_frequency: "daily",
  overdue_basis: "outstanding_agreed_balance",
  student_residency_confirmed: true,
  bank_statement_reviewed: true,
  background_check_notes: "",
  disbursement_method: "cash",
  custom_terms: false,
  custom_terms_reason: "",
};
const payment = (amount: number, payment_date: string): Repayment => ({
  id: payment_date,
  loan_id: "1",
  amount,
  payment_date,
  note: "",
});

describe("Loan financials", () => {
  it("charges 30% simple interest for a standard 30-day loan", () =>
    expect(agreedTotal(loan)).toBe(13000));
  it("charges no overdue interest on the due date", () =>
    expect(overdueInterest(loan, [], "2026-01-31")).toBe(0));
  it("charges 1% of the outstanding agreed balance per overdue day", () =>
    expect(overdueInterest(loan, [], "2026-02-02")).toBe(260));
  it("reduces later overdue charges after an installment", () =>
    expect(overdueInterest(loan, [payment(6500, "2026-02-01")], "2026-02-02")).toBe(195));
  it("subtracts repayments from agreed and overdue charges", () =>
    expect(balance(loan, [payment(6500, "2026-02-01")], "2026-02-02")).toBe(6695));
  it("marks outstanding loans overdue after their due date", () =>
    expect(loanStatus(loan, [], "2026-02-01")).toBe("Overdue"));
  it("rejects repayments exceeding the balance including overdue interest", () =>
    expect(validPayment(loan, [], 13130.01, "2026-02-01", "2026-02-01")).toBe(false));
  it("allows full settlement including overdue interest and marks it paid off", () => {
    const payments = [payment(13130, "2026-02-01")];
    expect(validPayment(loan, [], 13130, "2026-02-01", "2026-02-01")).toBe(true);
    expect(totalDue(loan, payments, "2026-02-01")).toBe(13130);
    expect(loanStatus(loan, payments, "2026-02-02")).toBe("Paid off");
  });
  it("rejects payments dated before disbursement or in the future", () => {
    expect(validPayment(loan, [], 100, "2025-12-31", "2026-02-01")).toBe(false);
    expect(validPayment(loan, [], 100, "2026-02-02", "2026-02-01")).toBe(false);
  });
});

describe("Per-loan overdue terms", () => {
  it("charges only completed weekly periods", () => {
    const weekly = { ...loan, overdue_rate: 2, overdue_frequency: "weekly" as const };
    expect(overdueInterest(weekly, [], "2026-02-06")).toBe(0);
    expect(overdueInterest(weekly, [], "2026-02-07")).toBe(260);
    expect(overdueInterest(weekly, [], "2026-02-14")).toBe(520);
  });
  it("uses calendar months anchored to the due date", () => {
    const monthly = { ...loan, overdue_rate: 3, overdue_frequency: "monthly" as const };
    expect(overdueInterest(monthly, [], "2026-02-27")).toBe(0);
    expect(overdueInterest(monthly, [], "2026-02-28")).toBe(390);
    expect(overdueInterest(monthly, [], "2026-03-31")).toBe(780);
  });
  it("can charge on original principal instead of the declining agreed balance", () => {
    const fixedBase = { ...loan, overdue_basis: "original_principal" as const };
    expect(overdueInterest(fixedBase, [payment(6500, "2026-02-01")], "2026-02-02")).toBe(200);
  });
  it("stops original-principal charges once the agreed balance is repaid", () => {
    const fixedBase = {
      ...loan,
      overdue_frequency: "weekly" as const,
      overdue_basis: "original_principal" as const,
    };
    expect(overdueInterest(fixedBase, [payment(13000, "2026-02-07")], "2026-02-21")).toBe(100);
  });
  it("supports zero overdue interest", () =>
    expect(overdueInterest({ ...loan, overdue_rate: 0 }, [], "2027-01-01")).toBe(0));
});
