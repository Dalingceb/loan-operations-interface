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
  overdue_daily_rate: number;
  student_residency_confirmed: boolean;
  bank_statement_reviewed: boolean;
  background_check_notes: string;
  disbursement_method: "cash" | "wire_transfer";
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

/** Simple daily interest on the agreed balance outstanding at the start of each overdue day. */
export function overdueInterest(loan: Loan, payments: Repayment[], asOf: string) {
  if (overdueDays(loan, asOf) === 0) return 0;
  const contracted = agreedTotal(loan);
  let charge = 0;
  for (
    let day = dayNumber(loan.due_date) + 1;
    day <= dayNumber(asOf);
    day += 1
  ) {
    const paidBefore = paidFor(loan.id, payments, dateFromDay(day - 1));
    const outstanding = Math.max(0, contracted - paidBefore);
    charge += (outstanding * loan.overdue_daily_rate) / 100;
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
