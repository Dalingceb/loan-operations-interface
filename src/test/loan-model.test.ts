import { describe, it, expect } from "vitest";
import { totalDue, balance, loanStatus, validPayment, type Loan } from "@/lib/loan-model";
const loan: Loan = {
  id: "1",
  borrower: "Test",
  email: "",
  principal: 10000,
  annual_rate: 12,
  term_months: 6,
  start_date: "2026-01-01",
  due_date: "2026-07-01",
  purpose: "Personal",
};
describe("Loan financials", () => {
  it("applies the agreed 12% once to the principal", () => expect(totalDue(loan)).toBe(11200));
  it("subtracts recorded repayments from the total", () =>
    expect(
      balance(loan, [
        { id: "p", loan_id: "1", amount: 2000, payment_date: "2026-02-01", note: "" },
      ]),
    ).toBe(9200));
  it("marks outstanding loans overdue after their due date", () =>
    expect(loanStatus(loan, [], "2026-07-02")).toBe("Overdue"));
  it("rejects repayments exceeding the outstanding balance", () =>
    expect(validPayment(loan, [], 11200.01)).toBe(false));
  it("allows full settlement and marks it paid off", () =>
    expect(
      loanStatus(
        loan,
        [{ id: "p", loan_id: "1", amount: 11200, payment_date: "2026-07-01", note: "" }],
        "2026-07-02",
      ),
    ).toBe("Paid off"));
});
