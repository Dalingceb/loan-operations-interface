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
export const sampleLoans: Loan[] = [
  {
    id: "LN-1028",
    borrower: "Olivia Rhye",
    email: "olivia.rhye@example.com",
    principal: 25000,
    annual_rate: 12,
    term_months: 12,
    start_date: "2026-01-10",
    due_date: "2027-01-10",
    purpose: "Business",
  },
  {
    id: "LN-1027",
    borrower: "Phoenix Baker",
    email: "phoenix.baker@example.com",
    principal: 15000,
    annual_rate: 10,
    term_months: 6,
    start_date: "2026-09-05",
    due_date: "2027-03-05",
    purpose: "Personal",
  },
  {
    id: "LN-1026",
    borrower: "Lana Steiner",
    email: "lana.steiner@example.com",
    principal: 32000,
    annual_rate: 14,
    term_months: 12,
    start_date: "2025-12-01",
    due_date: "2026-12-01",
    purpose: "Business",
  },
  {
    id: "LN-1025",
    borrower: "Demi Wilkinson",
    email: "demi.w@example.com",
    principal: 8500,
    annual_rate: 12,
    term_months: 6,
    start_date: "2026-07-20",
    due_date: "2027-01-20",
    purpose: "Personal",
  },
  {
    id: "LN-1024",
    borrower: "Drew Cano",
    email: "drew.cano@example.com",
    principal: 18000,
    annual_rate: 15,
    term_months: 12,
    start_date: "2026-06-08",
    due_date: "2027-06-08",
    purpose: "Business",
  },
  {
    id: "LN-1023",
    borrower: "Natali Craig",
    email: "natali.craig@example.com",
    principal: 12000,
    annual_rate: 10,
    term_months: 6,
    start_date: "2026-03-01",
    due_date: "2026-09-01",
    purpose: "Personal",
  },
  {
    id: "LN-1022",
    borrower: "Orlando Diggs",
    email: "orlando.d@example.com",
    principal: 22000,
    annual_rate: 12,
    term_months: 12,
    start_date: "2026-02-18",
    due_date: "2027-02-18",
    purpose: "Education",
  },
  {
    id: "LN-1021",
    borrower: "Andi Lane",
    email: "andi.lane@example.com",
    principal: 10000,
    annual_rate: 12,
    term_months: 6,
    start_date: "2026-02-05",
    due_date: "2026-08-05",
    purpose: "Personal",
  },
];
export const samplePayments: Repayment[] = [
  {
    id: "P1",
    loan_id: "LN-1028",
    amount: 12000,
    payment_date: "2026-10-10",
    note: "Bank transfer",
  },
  { id: "P2", loan_id: "LN-1027", amount: 2500, payment_date: "2026-11-05", note: "Bank transfer" },
  {
    id: "P3",
    loan_id: "LN-1026",
    amount: 24000,
    payment_date: "2026-11-01",
    note: "Bank transfer",
  },
  { id: "P4", loan_id: "LN-1025", amount: 3000, payment_date: "2026-12-05", note: "Bank transfer" },
  { id: "P5", loan_id: "LN-1024", amount: 6000, payment_date: "2026-12-04", note: "Bank transfer" },
  {
    id: "P6",
    loan_id: "LN-1023",
    amount: 12600,
    payment_date: "2026-09-01",
    note: "Final payment",
  },
  {
    id: "P7",
    loan_id: "LN-1022",
    amount: 11000,
    payment_date: "2026-10-18",
    note: "Bank transfer",
  },
  { id: "P8", loan_id: "LN-1021", amount: 6500, payment_date: "2026-08-05", note: "Bank transfer" },
];
