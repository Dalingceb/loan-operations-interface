import { useState, type FormEvent } from "react";
import { addMonths, format } from "date-fns";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  LayoutDashboard,
  HandCoins,
  Users,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Settings,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Search,
  Download,
  CalendarDays,
  Wallet,
  Coins,
  Clock,
  Ellipsis,
  LogOut,
  ShieldCheck,
  Menu,
  Check,
  GraduationCap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { usePortfolio } from "./portfolio";
import {
  agreedTotal,
  balance,
  totalDue,
  overdueInterest,
  paidFor,
  loanStatus,
  validPayment,
  roundMoney,
  type Loan,
} from "@/lib/loan-model";
import { createLoan, recordRepayment, deleteLoan } from "@/lib/loans.functions";
import { memberForRole, workspaceMembers } from "@/lib/members";
import { STANDARD_LOAN } from "@/lib/lending-policy";
import { ApplicationReview, type ReviewRequest } from "./application-review";
import { loanPurposeFor } from "@/lib/request-model";
export type View =
  "overview" | "loans" | "borrowers" | "repayments" | "reports" | "settings" | "applications";
const nav = [
  { to: "/workspace", label: "Overview", icon: LayoutDashboard, view: "overview" },
  { to: "/applications", label: "Applications", icon: ShieldCheck, view: "applications" },
  { to: "/loans", label: "Loans", icon: HandCoins, view: "loans" },
  { to: "/borrowers", label: "Borrowers", icon: Users, view: "borrowers" },
  { to: "/repayments", label: "Repayments", icon: ArrowLeftRight, view: "repayments" },
  { to: "/reports", label: "Reports", icon: ChartNoAxesCombined, view: "reports" },
] as const;
const titles = {
  overview: "Portfolio overview",
  loans: "Your loans",
  borrowers: "Borrowers",
  repayments: "Repayments",
  reports: "Financial reports",
  settings: "Workspace settings",
  applications: "Student applications",
};
const subtitles = {
  overview: "A clear picture of your lending business, all in one place.",
  loans: "Every loan, from disbursement to the final payment.",
  borrowers: "The people behind your portfolio.",
  repayments: "Keep every payment accounted for.",
  reports: "Understand where your money goes and how it performs.",
  settings: "Your workspace and account preferences.",
  applications: "BHOS dormitory requests, reviewed by Brilliance Dlamini.",
};
function initials(name: string) {
  return name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
}
function dateLabel(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function SignInScreen() {
  const [busy, setBusy] = useState(false);
  async function signIn(provider: "google") {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) toast.error(result.error.message);
    } catch {
      toast.error("Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-3 px-4">
      <img src="/favicon.svg" alt="" className="h-10 w-10" />
      <h1 className="text-xl font-semibold">DaliNvest Financial Services</h1>
      <p className="text-sm text-muted-foreground">Sign in to manage your loans and repayments.</p>
      <Button
        variant="outline"
        className="google-signin"
        disabled={busy}
        onClick={() => signIn("google")}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
          />
        </svg>
        Continue with Google
      </Button>
    </main>
  );
}
export function Dashboard({ view = "overview" }: { view?: View }) {
  const portfolio = usePortfolio();
  const { loans, payments, userId } = portfolio;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All loans");
  const [period, setPeriod] = useState("This year");
  const [mobile, setMobile] = useState(false);
  const [modal, setModal] = useState<"loan" | "payment" | null>(null);
  const [selected, setSelected] = useState<Loan | null>(null);
  const [customTerms, setCustomTerms] = useState(false);
  const [loanDraft, setLoanDraft] = useState<ReviewRequest | null>(null);
  const [interestRate, setInterestRate] = useState(String(STANDARD_LOAN.interestRate));
  const [duration, setDuration] = useState("30");
  const [durationUnit, setDurationUnit] = useState("days");
  const [busy, setBusy] = useState(false);
  const currency = "AZN";
  const saveLoan = useServerFn(createLoan);
  const savePayment = useServerFn(recordRepayment);
  const removeLoan = useServerFn(deleteLoan);
  const today = format(new Date(), "yyyy-MM-dd");
  const member = memberForRole(portfolio.role);
  const otherMember =
    portfolio.role === "partner" ? workspaceMembers.owner : workspaceMembers.partner;
  const money = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  const principal = loans.reduce((s, l) => s + l.principal, 0);
  const outstanding = loans.reduce((s, l) => s + balance(l, payments, today), 0);
  const collected = payments.reduce((s, p) => s + p.amount, 0);
  const agreed = loans.reduce((s, l) => s + agreedTotal(l), 0);
  const expected = loans.reduce((s, l) => s + totalDue(l, payments, today), 0);
  const overdueCharges = loans.reduce((s, l) => s + overdueInterest(l, payments, today), 0);
  const overdue = loans.filter((l) => loanStatus(l, payments, today) === "Overdue");
  const overdueAmount = overdue.reduce((s, l) => s + balance(l, payments, today), 0);
  const active = loans.filter((l) => loanStatus(l, payments, today) !== "Paid off");
  const filtered = loans.filter(
    (l) =>
      (l.borrower + " " + l.id + " " + l.email).toLowerCase().includes(search.toLowerCase()) &&
      (status === "All loans" || loanStatus(l, payments, today) === status),
  );
  const chartData = Array.from({ length: 12 }, (_, i) => {
    const month = `${today.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
    return {
      month: new Date(Number(today.slice(0, 4)), i, 1).toLocaleDateString("en-US", {
        month: "short",
      }),
      disbursed: loans
        .filter((l) => l.start_date.startsWith(month))
        .reduce((s, l) => s + l.principal, 0),
      collected: payments
        .filter((p) => p.payment_date.startsWith(month))
        .reduce((s, p) => s + p.amount, 0),
    };
  }).slice(period === "Last 6 months" ? 6 : 0);
  const statusCounts = ["Active", "Overdue", "Paid off"].map((label) => ({
    label,
    count: loans.filter((l) => loanStatus(l, payments, today) === label).length,
  }));
  function exportData() {
    const rows = [
      [
        "Loan ID",
        "Borrower",
        "Principal",
        "Agreed interest %",
        "Overdue rate %",
        "Overdue frequency",
        "Overdue basis",
        "Overdue interest",
        "Total due",
        "Paid",
        "Outstanding",
        "Status",
        "Due date",
      ],
      ...filtered.map((l) => [
        l.id,
        l.borrower,
        l.principal,
        l.annual_rate,
        l.overdue_rate,
        l.overdue_frequency,
        l.overdue_basis,
        overdueInterest(l, payments, today),
        totalDue(l, payments, today),
        paidFor(l.id, payments),
        balance(l, payments, today),
        loanStatus(l, payments, today),
        l.due_date,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "loan-portfolio.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Portfolio exported");
  }
  function closeLoanDialog() {
    setModal(null);
    setLoanDraft(null);
    setCustomTerms(false);
    setInterestRate(String(STANDARD_LOAN.interestRate));
    setDuration("30");
    setDurationUnit("days");
  }
  function startLoanFromRequest(request: ReviewRequest) {
    setLoanDraft(request);
    setCustomTerms(request.custom_terms);
    setInterestRate(String(STANDARD_LOAN.interestRate));
    setDuration(String(request.duration_days));
    setDurationUnit("days");
    setModal("loan");
  }
  async function submitLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const start = String(f.get("start_date"));
    const length = Number(duration);
    const unit = durationUnit;
    const startDay = new Date(start + "T12:00:00");
    const due =
      unit === "months"
        ? addMonths(startDay, length)
        : new Date(startDay.getTime() + length * (unit === "weeks" ? 7 : 1) * 864e5);
    // The database still needs a month count; the due date holds the real duration.
    const months =
      unit === "months" ? length : Math.ceil((due.getTime() - startDay.getTime()) / 864e5 / 30);
    const data = {
      borrower: String(f.get("borrower")),
      email: String(f.get("email")),
      principal: roundMoney(Number(f.get("principal"))),
      annual_rate: Number(interestRate),
      term_months: months,
      start_date: start,
      due_date: format(due, "yyyy-MM-dd"),
      purpose: String(f.get("purpose")),
      overdue_rate: Number(f.get("overdue_rate")),
      overdue_frequency: String(f.get("overdue_frequency")) as "daily" | "weekly" | "monthly",
      overdue_basis: String(f.get("overdue_basis")) as
        "outstanding_agreed_balance" | "original_principal",
      student_residency_confirmed: f.get("student_residency_confirmed") === "on",
      bank_statement_reviewed: f.get("bank_statement_reviewed") === "on",
      background_check_notes: String(f.get("background_check_notes")),
      disbursement_method: String(f.get("disbursement_method")) as "cash" | "wire_transfer",
      custom_terms: customTerms,
      custom_terms_reason: String(f.get("custom_terms_reason")),
    };
    setBusy(true);
    try {
      await saveLoan({ data });
      portfolio.refresh();
      closeLoanDialog();
      toast.success("Loan saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save loan");
    } finally {
      setBusy(false);
    }
  }
  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const loan = loans.find((l) => l.id === String(f.get("loan_id")));
    const amount = roundMoney(Number(f.get("amount")));
    const paymentDate = String(f.get("payment_date"));
    if (!loan || !validPayment(loan, payments, amount, paymentDate, today)) {
      toast.error("Enter an amount within the outstanding balance");
      return;
    }
    const data = {
      loan_id: loan.id,
      amount,
      payment_date: paymentDate,
      note: String(f.get("note")),
    };
    setBusy(true);
    try {
      await savePayment({ data });
      portfolio.refresh();
      setModal(null);
      setSelected(null);
      toast.success("Repayment recorded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to record repayment");
    } finally {
      setBusy(false);
    }
  }
  async function confirmDelete(loan: Loan) {
    if (
      !window.confirm(`Delete ${loan.borrower}'s loan and all its repayments? This is permanent.`)
    )
      return;
    setBusy(true);
    try {
      await removeLoan({ data: { id: loan.id } });
      setSelected(null);
      portfolio.refresh();
      toast.success("Loan deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to delete loan");
    } finally {
      setBusy(false);
    }
  }
  const table = (
    <div className="table-wrap">
      <table className="loan-table">
        <thead>
          <tr>
            <th>Borrower</th>
            <th>Loan amount</th>
            <th>Outstanding</th>
            <th>Interest rate</th>
            <th>Due date</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, view === "overview" ? 5 : undefined).map((l, i) => (
            <tr key={l.id}>
              <td>
                <div className="borrower-cell">
                  <span className={`avatar avatar-${i % 4}`}>{initials(l.borrower)}</span>
                  <span>
                    <Button variant="link" className="borrower-name" onClick={() => setSelected(l)}>
                      {l.borrower}
                    </Button>
                    <small>LN-{l.id.slice(0, 6).toUpperCase()}</small>
                  </span>
                </div>
              </td>
              <td>{money(l.principal)}</td>
              <td>{money(balance(l, payments, today))}</td>
              <td>
                {l.annual_rate}% <small className="inline-small">agreed</small>
              </td>
              <td>{dateLabel(l.due_date)}</td>
              <td>
                <span
                  className={
                    "status status-" +
                    loanStatus(l, payments, today).toLowerCase().replace(" ", "-")
                  }
                >
                  <i />
                  {loanStatus(l, payments, today)}
                </span>
              </td>
              <td>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={"View " + l.borrower + " loan"}
                  title={"View " + l.borrower + " loan"}
                  onClick={() => setSelected(l)}
                >
                  <Ellipsis />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {filtered.length === 0 && (
        <div className="empty-state">
          <HandCoins />
          <h3>No loans found</h3>
          <p>
            {loans.length
              ? "Try a different search or status."
              : "Add your first loan to start your portfolio."}
          </p>
          <Button onClick={() => setModal("loan")}>
            <Plus />
            New loan
          </Button>
        </div>
      )}
    </div>
  );
  if (!portfolio.authReady) return <div className="notice">Loading…</div>;
  if (!userId) return <SignInScreen />;
  if (portfolio.role === null)
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-3 px-4">
        <h1 className="text-xl font-semibold">No access</h1>
        <p className="text-sm text-muted-foreground">
          {portfolio.email} is not a member of this workspace.
        </p>
        <Button variant="outline" onClick={() => void supabase.auth.signOut()}>
          Sign out
        </Button>
      </main>
    );
  return (
    <div className="app-shell">
      {mobile && (
        <Button
          variant="ghost"
          className="navigation-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={"sidebar " + (mobile ? "sidebar-open" : "")}>
        <Link to="/workspace" className="brand" onClick={() => setMobile(false)}>
          <span className="brand-mark">
            <img src="/favicon.svg" alt="" />
          </span>
          <span className="brand-name">
            DaliNvest<small>FINANCIAL SERVICES</small>
          </span>
        </Link>
        <div className="workspace">
          <span className="workspace-monogram">W</span>
          <div>
            BHOS workspace<small>Main Campus Dormitory</small>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <Button
              key={n.view}
              asChild
              variant="ghost"
              className={"nav-item " + (view === n.view ? "nav-active" : "")}
            >
              <Link to={n.to} onClick={() => setMobile(false)}>
                <n.icon />
                {n.label}
                {n.view === "loans" && <span className="nav-count">{loans.length}</span>}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Button asChild variant="ghost" className="nav-item">
            <Link to="/students">
              <GraduationCap />
              Student portal
            </Link>
          </Button>
          <div className="secure-note">
            <span>
              <ShieldCheck size={14} />
              Private workspace
            </span>
          </div>
          <Button
            asChild
            variant="ghost"
            className={"nav-item " + (view === "settings" ? "nav-active" : "")}
          >
            <Link to="/settings" onClick={() => setMobile(false)}>
              <Settings />
              Settings
            </Link>
          </Button>
          <div className="account">
            <span className="account-avatar">{initials(member.name)}</span>
            <div>
              <strong>{member.name}</strong>
              <small>{member.title}</small>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void supabase.auth.signOut()}
            >
              <LogOut />
            </Button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label={mobile ? "Close navigation" : "Open navigation"}
              title={mobile ? "Close navigation" : "Open navigation"}
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              <Menu />
            </Button>
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{view === "overview" ? "Overview" : titles[view]}</strong>
          </div>
          <div className="topbar-right">
            <span className="topbar-divider" />
            <Button
              variant="ghost"
              size="icon"
              asChild
              title="Manage repayments"
              aria-label="Manage repayments"
            >
              <Link to="/repayments">
                <HandCoins />
              </Link>
            </Button>
            <span className="account-avatar small-avatar">{initials(member.name)}</span>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">DALINVEST FINANCIAL SERVICES</div>
              <h1>{titles[view]}</h1>
              <p>{subtitles[view]}</p>
            </div>
            <div className="heading-actions">
              <Button variant="outline" onClick={exportData}>
                <Download />
                Export
              </Button>
              <Button onClick={() => setModal("loan")}>
                <Plus />
                New loan
              </Button>
            </div>
          </div>
          {portfolio.loading && <div className="notice">Loading your portfolio…</div>}
          {portfolio.error && (
            <div className="notice error">
              {portfolio.error}
              <Button variant="outline" onClick={portfolio.refresh}>
                Try again
              </Button>
            </div>
          )}
          {(view === "overview" || view === "reports") && (
            <>
              <div className="metrics-grid">
                {[
                  {
                    label: "Total disbursed",
                    value: principal,
                    icon: Wallet,
                    detail: loans.length + " loans in your portfolio",
                    tone: 0,
                  },
                  {
                    label: "Outstanding balance",
                    value: outstanding,
                    icon: HandCoins,
                    detail: active.length + " active & overdue loans",
                    tone: 1,
                  },
                  {
                    label: "Total collected",
                    value: collected,
                    icon: Coins,
                    detail:
                      (expected ? (collected / expected) * 100 : 0).toFixed(1) +
                      "% of total receivables",
                    tone: 0,
                  },
                  {
                    label: "Overdue amount",
                    value: overdueAmount,
                    icon: Clock,
                    detail: overdue.length + " loans need attention",
                    tone: 2,
                  },
                ].map((m) => (
                  <div className="metric-card" key={m.label}>
                    <div className="metric-label">
                      {m.label}
                      <m.icon size={17} />
                    </div>
                    <div className="metric-value">{money(m.value)}</div>
                    <div className="metric-bottom">
                      <span className={m.tone === 2 ? "metric-warning" : "metric-detail"}>
                        {m.detail}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="charts-grid">
                <section className="chart-section">
                  <div className="section-heading">
                    <div>
                      <h2>Cash flow</h2>
                      <p>Disbursements and collections over time</p>
                    </div>
                    <select
                      aria-label="Chart period"
                      value={period}
                      onChange={(e) => setPeriod(e.target.value)}
                    >
                      <option>This year</option>
                      <option>Last 6 months</option>
                    </select>
                  </div>
                  <div className="chart-legend">
                    <span>
                      <i className="legend-disbursed" />
                      Disbursed
                    </span>
                    <span>
                      <i className="legend-collected" />
                      Collected
                    </span>
                  </div>
                  <div className="cash-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chartData}
                        margin={{ top: 10, right: 10, left: -16, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor="var(--chart-disbursed)"
                              stopOpacity={0.17}
                            />
                            <stop
                              offset="100%"
                              stopColor="var(--chart-disbursed)"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="var(--border)"
                          vertical={false}
                          strokeDasharray="3 4"
                        />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                          dy={9}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                          tickFormatter={(n) => (n === 0 ? "0" : `${n / 1000}k`)}
                        />
                        <Tooltip
                          formatter={(v) => money(Number(v))}
                          contentStyle={{
                            background: "var(--popover)",
                            borderColor: "var(--border)",
                            borderRadius: 6,
                            fontSize: 12,
                          }}
                        />
                        <Area
                          isAnimationActive={false}
                          name="Disbursed"
                          type="monotone"
                          dataKey="disbursed"
                          stroke="var(--chart-disbursed)"
                          strokeWidth={2.5}
                          fill="url(#cashFill)"
                        />
                        <Area
                          isAnimationActive={false}
                          name="Collected"
                          type="monotone"
                          dataKey="collected"
                          stroke="var(--chart-collected)"
                          strokeWidth={2.5}
                          fill="transparent"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="chart-footer">
                    <span>
                      <span className="live-dot" />
                      Portfolio activity
                    </span>
                    <span>{today.slice(0, 4)} calendar year</span>
                  </div>
                </section>
                <section className="distribution-section">
                  <div className="section-heading">
                    <div>
                      <h2>Loan breakdown</h2>
                      <p>By current status</p>
                    </div>
                    <HandCoins size={18} />
                  </div>
                  <div
                    className="donut"
                    role="img"
                    aria-label={statusCounts.map((s) => `${s.label}: ${s.count}`).join(", ")}
                  >
                    <svg viewBox="0 0 180 180">
                      <circle
                        cx="90"
                        cy="90"
                        r="68"
                        fill="none"
                        stroke="var(--muted)"
                        strokeWidth="23"
                      />
                      {statusCounts.map((s, i) => {
                        const prior = statusCounts.slice(0, i).reduce((v, a) => v + a.count, 0);
                        const length = loans.length ? (s.count / loans.length) * 427.26 : 0;
                        return (
                          <circle
                            key={s.label}
                            cx="90"
                            cy="90"
                            r="68"
                            fill="none"
                            stroke={`var(--status-${i})`}
                            strokeWidth="23"
                            strokeDasharray={`${Math.max(0, length - 4)} ${427.26 - Math.max(0, length - 4)}`}
                            strokeDashoffset={(-prior / (loans.length || 1)) * 427.26}
                            transform="rotate(-90 90 90)"
                          />
                        );
                      })}
                    </svg>
                    <div>
                      <strong>{loans.length}</strong>
                      <span>Total loans</span>
                    </div>
                  </div>
                  <div className="status-legend">
                    {statusCounts.map((s, i) => (
                      <div key={s.label}>
                        <span>
                          <i className={"legend-status-" + i} />
                          {s.label}
                        </span>
                        <strong>
                          {s.count}
                          <small>
                            {loans.length ? Math.round((s.count / loans.length) * 100) : 0}%
                          </small>
                        </strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
          {(view === "overview" || view === "loans") && (
            <section className="loans-section">
              <div className="section-heading">
                <div>
                  <h2>
                    {view === "overview" ? "Recent loans" : "Loan portfolio"}{" "}
                    <span className="count-badge">{loans.length}</span>
                  </h2>
                  <p>
                    {view === "overview"
                      ? "Your latest lending activity at a glance"
                      : "Manage your active, overdue and settled loans"}
                  </p>
                </div>
                {view === "overview" && (
                  <Button asChild variant="ghost">
                    <Link to="/loans">
                      View all loans
                      <ArrowRight />
                    </Link>
                  </Button>
                )}
              </div>
              <div className="table-toolbar">
                <div className="filter-tabs">
                  {["All loans", "Active", "Overdue", "Paid off"].map((s) => (
                    <Button
                      variant="ghost"
                      key={s}
                      className={status === s ? "filter-active" : ""}
                      aria-pressed={status === s}
                      onClick={() => setStatus(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
                <div className="search-field">
                  <Search size={16} />
                  <Input
                    aria-label="Search loans"
                    placeholder="Search borrower or loan…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
              {table}
              <div className="table-footer">
                Showing {Math.min(filtered.length, view === "overview" ? 5 : filtered.length)} of{" "}
                {filtered.length} loans <span>Amounts in {currency}</span>
              </div>
            </section>
          )}
          {view === "overview" && (
            <section className="bottom-summary">
              <div>
                <span className="summary-icon">
                  <CalendarDays />
                </span>
                <div>
                  <h3>Coming up next</h3>
                  <p>
                    {active.filter((l) => l.due_date >= today).length} loans with upcoming due dates
                  </p>
                </div>
              </div>
              <Button asChild variant="ghost">
                <Link to="/repayments">
                  Manage repayments
                  <ArrowRight />
                </Link>
              </Button>
            </section>
          )}
          {view === "borrowers" && (
            <>
              <div className="borrower-search search-field">
                <Search size={16} />
                <Input
                  placeholder="Search borrowers…"
                  aria-label="Search borrowers"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="borrowers-grid">
                {Array.from(new Set(filtered.map((l) => l.email || l.borrower))).map((key, i) => {
                  const group = filtered.filter((l) => (l.email || l.borrower) === key);
                  const l = group[0];
                  if (!l) return null;
                  return (
                    <div className="borrower-card" key={key}>
                      <div className="borrower-card-top">
                        <span className={`avatar avatar-${i % 4}`}>{initials(l.borrower)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={"View " + l.borrower}
                          title={"View " + l.borrower}
                          onClick={() => setSelected(l)}
                        >
                          <ArrowUpRight />
                        </Button>
                      </div>
                      <h3>{l.borrower}</h3>
                      <p>{l.email || "No email added"}</p>
                      <div className="borrower-stats">
                        <div>
                          <small>Loans</small>
                          <strong>{group.length}</strong>
                        </div>
                        <div>
                          <small>Outstanding</small>
                          <strong>
                            {money(group.reduce((s, l) => s + balance(l, payments, today), 0))}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!filtered.length && <div className="empty-state">No borrowers found</div>}
            </>
          )}
          {view === "repayments" && (
            <section className="loans-section">
              <div className="section-heading">
                <div>
                  <h2>
                    Payment history <span className="count-badge">{payments.length}</span>
                  </h2>
                  <p>Total collected: {money(collected)}</p>
                </div>
                <Button onClick={() => setModal("payment")} disabled={!active.length}>
                  <Plus />
                  Record payment
                </Button>
              </div>
              <div className="table-wrap">
                <table className="loan-table">
                  <thead>
                    <tr>
                      <th>Borrower</th>
                      <th>Amount</th>
                      <th>Payment date</th>
                      <th>Note</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...payments]
                      .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
                      .map((p) => (
                        <tr key={p.id}>
                          <td>{loans.find((l) => l.id === p.loan_id)?.borrower ?? "Loan"}</td>
                          <td className="payment-amount">+{money(p.amount)}</td>
                          <td>{dateLabel(p.payment_date)}</td>
                          <td>{p.note || "—"}</td>
                          <td>
                            <span className="status status-paid-off">
                              <Check size={12} />
                              Received
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!payments.length && <div className="empty-state">No repayments recorded yet</div>}
              </div>
            </section>
          )}
          {view === "reports" && (
            <section className="loans-section financial-summary">
              <div className="section-heading">
                <div>
                  <h2>Portfolio financials</h2>
                  <p>Agreed and overdue interest across the portfolio</p>
                </div>
                <Button variant="outline" onClick={exportData}>
                  <Download />
                  Download report
                </Button>
              </div>
              <div className="financial-grid">
                {[
                  { label: "Principal lent", value: principal },
                  { label: "Contracted interest", value: agreed - principal },
                  { label: "Overdue interest accrued", value: overdueCharges },
                  { label: "Total receivables", value: expected },
                  { label: "Repayments received", value: collected },
                  { label: "Remaining receivables", value: outstanding },
                  { label: "Overdue exposure", value: overdueAmount },
                ].map((s) => (
                  <div key={s.label}>
                    <span>{s.label}</span>
                    <strong>{money(s.value)}</strong>
                  </div>
                ))}
              </div>
              <div className="report-note">
                Interest is contracted, not recognized profit. Repayments include principal and
                interest; operating expenses are not included.
              </div>
            </section>
          )}
          {view === "applications" && <ApplicationReview onRecordLoan={startLoanFromRequest} />}
          {view === "settings" && (
            <>
              <section className="settings-section">
                <h2>Workspace</h2>
                <div className="settings-row">
                  <div>
                    <strong>Display currency</strong>
                    <p>Currency used throughout your portfolio</p>
                  </div>
                  <span className="settings-value">AZN · Azerbaijani manat</span>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>{member.name}</strong>
                    <p>
                      {member.title} · {portfolio.email}
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => void supabase.auth.signOut()}>
                    Sign out
                  </Button>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>{otherMember.name}</strong>
                    <p>{otherMember.title} and shared-workspace member</p>
                  </div>
                  <span className="settings-value">{otherMember.title}</span>
                </div>
              </section>
              <section className="settings-section">
                <h2>Lending policy</h2>
                <div className="settings-row">
                  <div>
                    <strong>Borrower eligibility</strong>
                    <p>
                      BHOS students residing in the Main Campus Dormitory only, with a valid bank
                      statement reviewed before disbursement.
                    </p>
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Standard terms</strong>
                    <p>
                      Up to 30 days at 30% simple interest. Installments are permitted, and custom
                      terms require a recorded client request.
                    </p>
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Due diligence and disbursement</strong>
                    <p>
                      Background checks are at the loan manager's discretion. Loans may be issued in
                      cash or by wire transfer.
                    </p>
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Overdue interest</strong>
                    <p>
                      Every loan records its own rate, charging frequency and calculation basis.
                    </p>
                  </div>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Manager authority</strong>
                    <p>
                      Brilliance Dlamini may approve or reject applications autonomously, without
                      communicating every decision to the partner.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
          <footer className="page-footer">
            <span>
              DaliNvest <span>Less admin. More clarity.</span>
            </span>
            <span>
              <ShieldCheck size={13} />
              Your workspace is private
            </span>
          </footer>
        </main>
      </div>
      <Dialog
        open={modal === "loan"}
        onOpenChange={(open) => {
          if (!open) closeLoanDialog();
        }}
      >
        <DialogContent className="loan-dialog">
          <DialogHeader>
            <DialogTitle>New loan</DialogTitle>
            <DialogDescription>
              Record the borrower's eligibility, agreed terms and overdue charges.
            </DialogDescription>
          </DialogHeader>
          {loanDraft && (
            <div className="verify-box">
              Prefilled from application <b>{loanDraft.id.slice(0, 8).toUpperCase()}</b>. Check
              every detail before saving.
              {loanDraft.disbursement_method === "wire_transfer" && (
                <>
                  <br />
                  Send to: {loanDraft.bank_name} · {loanDraft.account_holder} ·{" "}
                  <code>{loanDraft.account_number}</code>
                </>
              )}
            </div>
          )}
          <form key={loanDraft?.id ?? "new"} onSubmit={submitLoan} className="loan-form">
            <div className="form-pair">
              <label>
                Borrower name
                <Input
                  name="borrower"
                  required
                  maxLength={120}
                  placeholder="Full name"
                  defaultValue={loanDraft?.full_name ?? ""}
                />
              </label>
              <label>
                Email address <span className="optional">Optional</span>
                <Input
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  defaultValue={loanDraft?.email ?? ""}
                />
              </label>
            </div>
            <fieldset className="form-section">
              <legend>Borrower eligibility</legend>
              <label className="check-label">
                <input type="checkbox" name="student_residency_confirmed" required />
                <span>
                  I confirm the borrower is a student residing in the Main Campus Dormitory.
                </span>
              </label>
              <label className="check-label">
                <input type="checkbox" name="bank_statement_reviewed" required />
                <span>I have reviewed a valid bank statement evidencing repayment ability.</span>
              </label>
              <label>
                Background check and due diligence notes <span className="optional">Optional</span>
                <textarea
                  name="background_check_notes"
                  maxLength={2000}
                  rows={3}
                  defaultValue={
                    loanDraft
                      ? `Application ${loanDraft.id.slice(0, 8).toUpperCase()}. Dorm group membership, student number and bank statement checked on ${today}.`
                      : ""
                  }
                  placeholder="Checks performed, references and manager assessment…"
                />
              </label>
            </fieldset>
            <div className="form-pair">
              <label>
                Loan amount ({currency})
                <Input
                  name="principal"
                  type="number"
                  min="0.01"
                  max="100000000"
                  step="0.01"
                  required
                  placeholder="10,000"
                  defaultValue={loanDraft?.amount ?? ""}
                />
              </label>
              <label>
                Disbursement method
                <select
                  name="disbursement_method"
                  defaultValue={loanDraft?.disbursement_method ?? "cash"}
                >
                  <option value="cash">Cash</option>
                  <option value="wire_transfer">Wire transfer</option>
                </select>
              </label>
            </div>
            <fieldset className="form-section">
              <legend>Loan terms</legend>
              <label className="check-label">
                <input
                  type="checkbox"
                  name="custom_terms"
                  checked={customTerms}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setCustomTerms(checked);
                    if (!checked) {
                      setInterestRate(String(STANDARD_LOAN.interestRate));
                      setDuration("30");
                      setDurationUnit("days");
                    }
                  }}
                />
                <span>The client requested custom loan terms.</span>
              </label>
              <div className="form-pair">
                <label>
                  Simple interest (% for the whole loan)
                  <Input
                    name="annual_rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={interestRate}
                    readOnly={!customTerms}
                    onChange={(event) => setInterestRate(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Disbursement date
                  <Input name="start_date" type="date" defaultValue={today} required />
                </label>
              </div>
              <div className="form-pair">
                <label>
                  Duration
                  <span className="form-pair duration-fields">
                    <Input
                      name="duration"
                      type="number"
                      min="1"
                      step="1"
                      value={duration}
                      onChange={(event) => setDuration(event.target.value)}
                      required
                    />
                    <select
                      name="unit"
                      aria-label="Duration unit"
                      value={durationUnit}
                      onChange={(event) => setDurationUnit(event.target.value)}
                    >
                      <option value="days">days</option>
                      <option value="weeks">weeks</option>
                      <option value="months">months</option>
                    </select>
                  </span>
                </label>
                <label>
                  Purpose
                  <select
                    name="purpose"
                    defaultValue={loanDraft ? loanPurposeFor(loanDraft.purpose) : "Education"}
                  >
                    <option>Personal</option>
                    <option>Business</option>
                    <option>Education</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>
              {customTerms && (
                <label>
                  Reason for custom terms
                  <textarea
                    name="custom_terms_reason"
                    minLength={5}
                    maxLength={1000}
                    rows={2}
                    required
                    defaultValue={loanDraft?.custom_terms_reason ?? ""}
                    placeholder="Record the client's request and the agreed variation…"
                  />
                </label>
              )}
              <p className="form-note">
                Standard loans carry 30% simple interest for no more than 30 days. Installments are
                allowed; the remaining agreed balance is due on the due date.
              </p>
            </fieldset>
            <fieldset className="form-section">
              <legend>Overdue interest</legend>
              <div className="form-pair">
                <label>
                  Rate per completed period (%)
                  <Input
                    name="overdue_rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.001"
                    defaultValue={STANDARD_LOAN.overdueDailyRate}
                    required
                  />
                </label>
                <label>
                  Charging frequency
                  <select name="overdue_frequency" defaultValue="daily">
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </label>
              </div>
              <label>
                Calculation basis
                <select name="overdue_basis" defaultValue="outstanding_agreed_balance">
                  <option value="outstanding_agreed_balance">Outstanding agreed balance</option>
                  <option value="original_principal">
                    Original principal until the agreed balance is repaid
                  </option>
                </select>
              </label>
              <p className="form-note">
                Interest is added after each completed overdue period. Payments made during a period
                reduce later charges on the outstanding-agreed-balance basis.
              </p>
            </fieldset>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Create loan"}
              <ArrowRight />
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!selected && modal !== "payment"}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.borrower}</DialogTitle>
                <DialogDescription>{selected.email || "Loan details"}</DialogDescription>
              </DialogHeader>
              <span
                className={
                  "status status-" +
                  loanStatus(selected, payments, today).toLowerCase().replace(" ", "-")
                }
              >
                {loanStatus(selected, payments, today)}
              </span>
              <div className="detail-grid">
                {[
                  ["Principal", money(selected.principal)],
                  ["Agreed balance", money(agreedTotal(selected))],
                  ["Overdue interest", money(overdueInterest(selected, payments, today))],
                  ["Total due today", money(totalDue(selected, payments, today))],
                  ["Repaid", money(paidFor(selected.id, payments))],
                  ["Outstanding", money(balance(selected, payments, today))],
                  ["Agreed interest", selected.annual_rate + "% simple"],
                  [
                    "Overdue terms",
                    `${selected.overdue_rate}% per ${
                      selected.overdue_frequency === "daily"
                        ? "day"
                        : selected.overdue_frequency === "weekly"
                          ? "week"
                          : "month"
                    }`,
                  ],
                  [
                    "Overdue basis",
                    selected.overdue_basis === "original_principal"
                      ? "Original principal"
                      : "Outstanding agreed balance",
                  ],
                  [
                    "Duration",
                    Math.round(
                      (Date.parse(selected.due_date) - Date.parse(selected.start_date)) / 864e5,
                    ) + " days",
                  ],
                  ["Disbursed", dateLabel(selected.start_date)],
                  ["Due date", dateLabel(selected.due_date)],
                  [
                    "Disbursement",
                    selected.disbursement_method === "wire_transfer" ? "Wire transfer" : "Cash",
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <Button
                onClick={() => setModal("payment")}
                disabled={balance(selected, payments, today) === 0}
              >
                <Plus />
                Record repayment
              </Button>
              {portfolio.role === "owner" && (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => confirmDelete(selected)}
                >
                  Delete loan
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={modal === "payment"}
        onOpenChange={(open) => {
          if (!open) {
            setModal(null);
            setSelected(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record repayment</DialogTitle>
            <DialogDescription>Add a received payment to a loan.</DialogDescription>
          </DialogHeader>
          <form className="loan-form" onSubmit={submitPayment}>
            <label>
              Loan
              <select name="loan_id" defaultValue={selected?.id ?? active[0]?.id} required>
                {active.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.borrower} — {money(balance(l, payments, today))} outstanding
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amount ({currency})
              <Input type="number" name="amount" min="0.01" step="0.01" required />
            </label>
            <label>
              Payment date
              <Input type="date" name="payment_date" defaultValue={today} max={today} required />
            </label>
            <label>
              Note
              <Input name="note" maxLength={500} placeholder="Bank transfer, reference…" />
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Record payment"}
              <Check />
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
