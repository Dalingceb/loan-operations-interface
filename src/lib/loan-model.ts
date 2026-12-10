export type OverdueFrequency = "daily" | "weekly" | "monthly";
export type OverdueBasis = "outstanding_agreed_balance" | "original_principal";

export type Loan = {
  id: string;
  borrower: string;
  email: string;
  principal: number;
  annual_rate: number;
  term_months: number;
  start_date: string;
  due_date: string;
  purpose: string;
  overdue_rate: number;
  overdue_frequency: OverdueFrequency;
  overdue_basis: OverdueBasis;
  student_residency_confirmed: boolean;
  bank_statement_reviewed: boolean;
  background_check_notes: string;
  disbursement_method: string;
  custom_terms: boolean;
  custom_terms_reason: string;
};
export type Repayment = {
  id: string;
  loan_id: string;
  amount: number;
  payment_date: string;
  note: string;
};

const DAY = 86_400_000;
const dayNumber = (date: string) => Date.parse(date + "T00:00:00Z") / DAY;
const dateFromDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function agreedTotal(loan: Loan) {
  return roundMoney(loan.principal * (1 + loan.annual_rate / 100));
}

export function paidFor(id: string, payments: Repayment[], asOf?: string) {
  return roundMoney(
    payments
      .filter((p) => p.loan_id === id && (!asOf || p.payment_date <= asOf))
      .reduce((sum, payment) => sum + payment.amount, 0),
  );
}

export function overdueDays(loan: Loan, asOf: string) {
  return Math.max(0, dayNumber(asOf) - dayNumber(loan.due_date));
}

function periodEnd(loan: Loan, periods: number) {
  if (loan.overdue_frequency === "daily") return dateFromDay(dayNumber(loan.due_date) + periods);
  if (loan.overdue_frequency === "weekly")
    return dateFromDay(dayNumber(loan.due_date) + periods * 7);

  const anchor = new Date(loan.due_date + "T00:00:00Z");
  const firstOfTargetMonth = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + periods, 1),
  );
  const lastDay = new Date(
    Date.UTC(firstOfTargetMonth.getUTCFullYear(), firstOfTargetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  firstOfTargetMonth.setUTCDate(Math.min(anchor.getUTCDate(), lastDay));
  return firstOfTargetMonth.toISOString().slice(0, 10);
}

/**
 * Charges simple interest after each completed overdue period. The balance at
 * the start of a period sets its charge, so installments reduce later charges.
 */
export function overdueInterest(loan: Loan, payments: Repayment[], asOf: string) {
  if (asOf <= loan.due_date || loan.overdue_rate === 0) return 0;
  const contracted = agreedTotal(loan);
  let charge = 0;
  let periods = 1;
  let basisDate = loan.due_date;
  let end = periodEnd(loan, periods);

  while (end <= asOf) {
    const paidBefore = paidFor(loan.id, payments, basisDate);
    const chargeBase =
      loan.overdue_basis === "original_principal"
        ? paidBefore >= contracted
          ? 0
          : loan.principal
        : Math.max(0, contracted - paidBefore);
    charge += (chargeBase * loan.overdue_rate) / 100;
    basisDate = end;
    periods += 1;
    end = periodEnd(loan, periods);
  }
  return roundMoney(charge);
}

export function totalDue(loan: Loan, payments: Repayment[], asOf: string) {
  return roundMoney(agreedTotal(loan) + overdueInterest(loan, payments, asOf));
}

export function balance(loan: Loan, payments: Repayment[], asOf: string) {
  return Math.max(0, roundMoney(totalDue(loan, payments, asOf) - paidFor(loan.id, payments, asOf)));
}

export function loanStatus(loan: Loan, payments: Repayment[], today: string) {
  return balance(loan, payments, today) <= 0
    ? "Paid off"
    : loan.due_date < today
      ? "Overdue"
      : "Active";
}

export function validPayment(
  loan: Loan,
  payments: Repayment[],
  amount: number,
  paymentDate: string,
  today: string,
) {
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    paymentDate < loan.start_date ||
    paymentDate > today
  )
    return false;
  const candidate: Repayment = {
    id: "candidate",
    loan_id: loan.id,
    amount,
    payment_date: paymentDate,
    note: "",
  };
  const nextPayments = [...payments, candidate];
  return paidFor(loan.id, nextPayments) <= totalDue(loan, nextPayments, today) + 0.001;
}
