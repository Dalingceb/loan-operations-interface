export const STANDARD_LOAN = {
  maximumDays: 30,
  interestRate: 30,
  overdueDailyRate: 1,
} as const;

export type LoanPolicyInput = {
  annual_rate: number;
  start_date: string;
  due_date: string;
  custom_terms: boolean;
  custom_terms_reason: string;
  student_residency_confirmed: boolean;
  bank_statement_reviewed: boolean;
};

export function loanPolicyError(loan: LoanPolicyInput) {
  if (!loan.student_residency_confirmed)
    return "Confirm that the borrower is a student residing in the Main Campus Dormitory.";
  if (!loan.bank_statement_reviewed)
    return "Confirm that a valid bank statement evidencing repayment ability has been reviewed.";

  const duration = Math.round(
    (Date.parse(loan.due_date + "T00:00:00Z") - Date.parse(loan.start_date + "T00:00:00Z")) /
      86_400_000,
  );
  if (!Number.isFinite(duration) || duration < 1) return "The due date must follow the start date.";

  if (loan.custom_terms) {
    if (loan.custom_terms_reason.trim().length < 5)
      return "Explain the client's requested custom terms.";
  } else {
    if (loan.annual_rate !== STANDARD_LOAN.interestRate)
      return `Standard loans carry ${STANDARD_LOAN.interestRate}% simple interest. Use custom terms for a different rate.`;
    if (duration > STANDARD_LOAN.maximumDays)
      return `Standard loans cannot exceed ${STANDARD_LOAN.maximumDays} days. Use custom terms for a longer duration.`;
  }
  return null;
}
