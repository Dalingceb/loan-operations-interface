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
};
export type Repayment = {
  id: string;
  loan_id: string;
  amount: number;
  payment_date: string;
  note: string;
};
export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function totalDue(loan: Loan) {
  return roundMoney(loan.principal * (1 + ((loan.annual_rate / 100) * loan.term_months) / 12));
}
export function paidFor(id: string, payments: Repayment[]) {
  return roundMoney(payments.filter((p) => p.loan_id === id).reduce((s, p) => s + p.amount, 0));
}
export function balance(loan: Loan, payments: Repayment[]) {
  return Math.max(0, roundMoney(totalDue(loan) - paidFor(loan.id, payments)));
}
export function loanStatus(loan: Loan, payments: Repayment[], today: string) {
  return balance(loan, payments) <= 0 ? "Paid off" : loan.due_date < today ? "Overdue" : "Active";
}
export function validPayment(loan: Loan, payments: Repayment[], amount: number) {
  return Number.isFinite(amount) && amount > 0 && amount <= balance(loan, payments);
}
