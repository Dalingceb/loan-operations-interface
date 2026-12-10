import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  ArrowUpRight,
  LogOut,
  FileText,
  Check,
  Banknote,
  Landmark,
  UsersRound,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortfolio } from "./portfolio";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { getMyRequests, submitRequest } from "@/lib/requests.functions";
import {
  PURPOSES,
  REPAYMENT_SOURCES,
  dueDateFrom,
  requestEstimate,
  requestSchema,
} from "@/lib/request-model";
import { STANDARD_LOAN } from "@/lib/lending-policy";

const steps = [
  { icon: Send, title: "Request" },
  { icon: UsersRound, title: "Verification" },
  { icon: Banknote, title: "Disbursement" },
];

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className={error ? "has-error" : undefined}>
      {label}
      {children}
      {error && (
        <small role="alert" className="field-error">
          {error}
        </small>
      )}
    </label>
  );
}

export function StudentPortal() {
  const { userId, authReady, role, email } = usePortfolio();
  const [tab, setTab] = useState<"request" | "history">("request");
  const [amount, setAmount] = useState("");
  const [custom, setCustom] = useState(false);
  const [customDays, setCustomDays] = useState("");
  const days = custom && customDays ? Number(customDays) : STANDARD_LOAN.maximumDays;
  const [method, setMethod] = useState<"cash" | "wire_transfer">("cash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState("");
  const client = useQueryClient();
  const send = useServerFn(submitRequest);
  const load = useServerFn(getMyRequests);
  const requests = useQuery({
    queryKey: ["my-requests", userId],
    queryFn: () => load(),
    enabled: !!userId,
  });
  const pending = requests.data?.find((r) => r.status === "pending");
  const today = format(new Date(), "yyyy-MM-dd");
  const dueOn = dueDateFrom(today, days);
  const locked = !userId || !!pending;

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin + "/students",
      });
      if (result.error) setError(result.error.message);
    } catch {
      setError("Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("statement");
    setError("");
    setFieldErrors({});
    setSuccess("");
    let statementError = "";
    if (!(file instanceof File) || file.size === 0) statementError = "Add your bank statement.";
    else if (
      file.size > 5 * 1024 * 1024 ||
      !["application/pdf", "image/jpeg", "image/png"].includes(file.type)
    )
      statementError = "Use a PDF, JPG or PNG statement up to 5 MB.";
    const extension =
      file instanceof File && file.type === "application/pdf"
        ? "pdf"
        : file instanceof File && file.type === "image/png"
          ? "png"
          : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const text = (name: string) => String(values.get(name) ?? "");
    const wire = method === "wire_transfer";
    const parsed = requestSchema.safeParse({
      full_name: text("full_name"),
      student_id: text("student_id"),
      room: text("room"),
      phone: text("phone"),
      amount: Number(amount),
      duration_days: days,
      purpose: text("purpose"),
      repayment_plan: text("repayment_plan"),
      custom_terms: custom,
      custom_terms_reason: custom ? text("custom_terms_reason") : "",
      disbursement_method: method,
      bank_name: wire ? text("bank_name") : "",
      account_holder: wire ? text("account_holder") : "",
      account_number: wire ? text("account_number") : "",
      bhos_student_confirmed: values.get("bhos_student_confirmed") === "on",
      dorm_residency_confirmed: values.get("dorm_residency_confirmed") === "on",
      terms_accepted: values.get("terms_accepted") === "on",
      statement_path: path,
    });
    if (!parsed.success || statementError || !(file instanceof File)) {
      const errors: Record<string, string> = {};
      if (!parsed.success)
        for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
      if (statementError) errors["statement"] = statementError;
      setFieldErrors(errors);
      setError("Please fix the highlighted fields.");
      requestAnimationFrame(() =>
        document
          .querySelector(".student-form .has-error, .student-form .field-error")
          ?.scrollIntoView?.({ block: "center", behavior: "smooth" }),
      );
      return;
    }
    setBusy(true);
    let uploaded = false;
    try {
      const upload = await supabase.storage.from("application-documents").upload(path, file);
      if (upload.error) throw new Error("Your statement could not be uploaded. Please try again.");
      uploaded = true;
      const result = await send({ data: parsed.data });
      setSuccess(`Request ${result.id.slice(0, 8).toUpperCase()} submitted.`);
      form.reset();
      setAmount("");
      setCustom(false);
      setCustomDays("");
      setMethod("cash");
      setTab("history");
      await client.invalidateQueries({ queryKey: ["my-requests"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit your request.");
      if (uploaded) await supabase.storage.from("application-documents").remove([path]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="student-page">
      <header className="student-header">
        <Link to="/" className="student-brand">
          <img src="/favicon.svg" alt="" />
          <span>
            DaliNvest<small>FINANCIAL SERVICES</small>
          </span>
        </Link>
        <div className="student-header-actions">
          <Button asChild variant="ghost">
            <Link to="/workspace">
              {role ? "Workspace" : "Staff access"}
              <ArrowUpRight />
            </Link>
          </Button>
          {userId && (
            <Button
              variant="ghost"
              size="icon"
              title="Sign out"
              aria-label="Sign out"
              onClick={async () => {
                await client.cancelQueries();
                client.clear();
                await supabase.auth.signOut();
              }}
            >
              <LogOut />
            </Button>
          )}
        </div>
      </header>

      <section className="dorm-hero">
        <div className="dorm-hero-inner">
          <div className="dorm-hero-copy">
            <div className="campus-label">BHOS · MAIN CAMPUS DORMITORY</div>
            <h1>Student Loans</h1>
            <p>Short-term loans for Main Campus Dormitory residents.</p>
            <ul className="dorm-facts">
              <li>
                <strong>{STANDARD_LOAN.maximumDays} days</strong>
                <span>standard term</span>
              </li>
              <li>
                <strong>{STANDARD_LOAN.interestRate}%</strong>
                <span>simple interest</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <main className="student-main">
        <ol className="dorm-steps" aria-label="Process">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="dorm-step-icon">
                <s.icon size={18} />
              </span>
              <div>
                <strong>
                  {i + 1}. {s.title}
                </strong>
              </div>
            </li>
          ))}
        </ol>

        <div className="student-layout" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
          <section className="student-request-section">
            <div className="student-tabs" role="tablist" aria-label="Student portal">
              <Button
                variant="ghost"
                role="tab"
                aria-selected={tab === "request"}
                onClick={() => setTab("request")}
              >
                Request a loan
              </Button>
              <Button
                variant="ghost"
                role="tab"
                aria-selected={tab === "history"}
                onClick={() => setTab("history")}
              >
                My requests {requests.data?.length ? `(${requests.data.length})` : ""}
              </Button>
            </div>
            {success && (
              <div role="status" className="student-success">
                <Check size={18} />
                {success}
              </div>
            )}
            {error && (
              <p role="alert" className="text-destructive py-3">
                {error}
              </p>
            )}

            {tab === "request" ? (
              <form className="student-form" onSubmit={submit} noValidate>
                {!userId && (
                  <div className="student-gate">
                    <div>
                      <strong>Sign in to continue</strong>
                    </div>
                    <Button
                      type="button"
                      disabled={busy || !authReady}
                      onClick={() => void signIn()}
                    >
                      {busy ? "Connecting…" : "Continue with Google"}
                      <ArrowUpRight />
                    </Button>
                  </div>
                )}
                {userId && pending && (
                  <div className="student-gate">
                    <div>
                      <strong>Request under review</strong>
                      <p>
                        One request at a time. Reference {pending.id.slice(0, 8).toUpperCase()}.
                      </p>
                    </div>
                    <Button type="button" variant="outline" onClick={() => setTab("history")}>
                      View status
                    </Button>
                  </div>
                )}
                {userId && !pending && email && (
                  <p className="student-signed">
                    Signed in as <strong>{email}</strong>
                  </p>
                )}

                <fieldset disabled={busy || locked}>
                  <div className="student-card">
                    <h2>
                      <span>1</span>Applicant
                    </h2>
                    <div className="student-form-grid">
                      <Field label="Full name" error={fieldErrors["full_name"]}>
                        <Input name="full_name" autoComplete="name" maxLength={120} />
                      </Field>
                      <Field label="Dormitory room" error={fieldErrors["room"]}>
                        <Input name="room" maxLength={60} placeholder="e.g. 214" />
                      </Field>
                      <Field label="Phone number" error={fieldErrors["phone"]}>
                        <Input name="phone" type="tel" autoComplete="tel" maxLength={40} />
                      </Field>
                      <Field label="Student number" error={fieldErrors["student_id"]}>
                        <Input name="student_id" maxLength={60} autoComplete="off" />
                      </Field>
                    </div>
                  </div>

                  <div className="student-card">
                    <h2>
                      <span>2</span>Loan
                    </h2>
                    <div className="student-form-grid">
                      <Field label="Amount (AZN)" error={fieldErrors["amount"]}>
                        <Input
                          name="amount"
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          value={amount}
                          placeholder="0.00"
                          onChange={(e) => setAmount(e.target.value)}
                        />
                      </Field>
                      <Field label="Purpose" error={fieldErrors["purpose"]}>
                        <select name="purpose" defaultValue="">
                          <option value="" disabled>
                            Select
                          </option>
                          {PURPOSES.map((p) => (
                            <option key={p}>{p}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Repayment source" error={fieldErrors["repayment_plan"]}>
                        <select name="repayment_plan" defaultValue="">
                          <option value="" disabled>
                            Select
                          </option>
                          {REPAYMENT_SOURCES.map((p) => (
                            <option key={p}>{p}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <label className="student-check">
                      <input
                        type="checkbox"
                        checked={custom}
                        onChange={(e) => {
                          setCustom(e.target.checked);
                          if (!e.target.checked) setCustomDays("");
                        }}
                      />
                      Request custom terms
                    </label>
                    {custom && (
                      <div className="student-form-grid">
                        <Field label="Duration (days)" error={fieldErrors["duration_days"]}>
                          <Input
                            name="duration_days"
                            type="number"
                            inputMode="numeric"
                            min="1"
                            max={365}
                            value={customDays}
                            placeholder={String(STANDARD_LOAN.maximumDays)}
                            onChange={(e) => setCustomDays(e.target.value)}
                          />
                        </Field>
                        <Field label="Requested terms" error={fieldErrors["custom_terms_reason"]}>
                          <textarea name="custom_terms_reason" maxLength={1000} rows={2} />
                        </Field>
                      </div>
                    )}
                    {!custom && Number(amount) > 0 && (
                      <div className="student-estimate">
                        <span>
                          Repayable by{" "}
                          <b>
                            {new Date(dueOn + "T12:00:00").toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </b>
                        </span>
                        <strong>AZN {requestEstimate(Number(amount) || 0).toFixed(2)}</strong>
                      </div>
                    )}
                  </div>

                  <div className="student-card">
                    <h2>
                      <span>3</span>Disbursement
                    </h2>
                    <div
                      className="method-choice"
                      role="radiogroup"
                      aria-label="Disbursement method"
                    >
                      <label className={method === "cash" ? "method-selected" : ""}>
                        <input
                          type="radio"
                          name="method"
                          checked={method === "cash"}
                          onChange={() => setMethod("cash")}
                        />
                        <Banknote size={20} />
                        <strong>Cash</strong>
                      </label>
                      <label className={method === "wire_transfer" ? "method-selected" : ""}>
                        <input
                          type="radio"
                          name="method"
                          checked={method === "wire_transfer"}
                          onChange={() => setMethod("wire_transfer")}
                        />
                        <Landmark size={20} />
                        <strong>Wire transfer</strong>
                      </label>
                    </div>
                    {method === "wire_transfer" && (
                      <div className="student-form-grid">
                        <Field label="Bank name" error={fieldErrors["bank_name"]}>
                          <Input name="bank_name" maxLength={120} autoComplete="off" />
                        </Field>
                        <Field label="Account holder" error={fieldErrors["account_holder"]}>
                          <Input name="account_holder" maxLength={120} autoComplete="off" />
                        </Field>
                        <div className="student-wide">
                          <Field label="IBAN" error={fieldErrors["account_number"]}>
                            <Input
                              name="account_number"
                              maxLength={60}
                              autoComplete="off"
                              spellCheck={false}
                              placeholder="AZ00 XXXX 0000 0000 0000 0000 0000"
                            />
                          </Field>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="student-card">
                    <h2>
                      <span>4</span>Documents and agreement
                    </h2>
                    <Field label="Bank statement for the last 3 months" error={fieldErrors["statement"]}>
                      <input
                        className="student-file"
                        name="statement"
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                      />
                    </Field>
                    <label className="student-check">
                      <input name="bhos_student_confirmed" type="checkbox" />I am a current BHOS
                      student.
                    </label>
                    {fieldErrors["bhos_student_confirmed"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["bhos_student_confirmed"]}
                      </small>
                    )}
                    <label className="student-check">
                      <input name="dorm_residency_confirmed" type="checkbox" />I reside in the Main
                      Campus Dormitory.
                    </label>
                    {fieldErrors["dorm_residency_confirmed"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["dorm_residency_confirmed"]}
                      </small>
                    )}
                    <div className="student-terms">
                      <strong>Terms</strong>
                      <ul>
                        <li>
                          Standard term: up to {STANDARD_LOAN.maximumDays} days at{" "}
                          {STANDARD_LOAN.interestRate}% simple interest.
                        </li>
                        <li>Installments are permitted. The balance is due on the due date.</li>
                        <li>
                          Overdue balances accrue {STANDARD_LOAN.overdueDailyRate}% per day unless
                          other terms are agreed.
                        </li>
                        <li>
                          Approval does not constitute disbursement. Final terms are confirmed
                          before funds are released.
                        </li>
                      </ul>
                    </div>
                    <label className="student-check">
                      <input name="terms_accepted" type="checkbox" />I have read and accept the
                      terms.
                    </label>
                    {fieldErrors["terms_accepted"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["terms_accepted"]}
                      </small>
                    )}
                    <Button type="submit" disabled={busy || locked}>
                      {busy ? "Submitting…" : "Submit request"}
                      <ArrowUpRight />
                    </Button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <section className="student-history">
                <h2>My requests</h2>
                {!userId ? (
                  <>
                    <p>Sign in to view your requests.</p>
                    <Button disabled={busy} onClick={() => void signIn()}>
                      Continue with Google
                    </Button>
                  </>
                ) : requests.isPending ? (
                  <p>Loading…</p>
                ) : requests.error ? (
                  <>
                    <p role="alert">{requests.error.message}</p>
                    <Button variant="outline" onClick={() => void requests.refetch()}>
                      Try again
                    </Button>
                  </>
                ) : !requests.data?.length ? (
                  <div className="student-empty">
                    <FileText />
                    <h3>No requests</h3>
                    <Button variant="outline" onClick={() => setTab("request")}>
                      Request a loan
                    </Button>
                  </div>
                ) : (
                  requests.data.map((r) => (
                    <article key={r.id} className="student-request-item">
                      <div>
                        <strong>AZN {Number(r.amount).toFixed(2)}</strong>
                        <span
                          className={`status status-${r.status === "pending" ? "active" : r.status === "approved" ? "paid-off" : "overdue"}`}
                        >
                          {r.status === "pending"
                            ? "Pending review"
                            : r.status === "approved"
                              ? "Approved"
                              : "Declined"}
                        </span>
                      </div>
                      <ol className="request-track" aria-label="Request progress">
                        <li className="done">Submitted</li>
                        <li className={r.status === "pending" ? "current" : "done"}>
                          Verification
                        </li>
                        <li
                          className={
                            r.status === "pending"
                              ? ""
                              : r.status === "approved"
                                ? "done"
                                : "declined"
                          }
                        >
                          {r.status === "declined" ? "Declined" : "Approved"}
                        </li>
                      </ol>
                      <p>
                        {r.duration_days} days · {r.purpose} ·{" "}
                        {r.disbursement_method === "cash" ? "Cash" : "Wire transfer"} ·{" "}
                        {new Date(r.created_at).toLocaleDateString("en-GB")} ·{" "}
                        {r.id.slice(0, 8).toUpperCase()}
                      </p>
                      {r.decision_note && <p className="student-decision">{r.decision_note}</p>}
                      {r.status === "approved" && (
                        <small>
                          Approval does not constitute disbursement. Final terms will be confirmed
                          before funds are released.
                        </small>
                      )}
                    </article>
                  ))
                )}
              </section>
            )}
          </section>
        </div>
      </main>
      <footer className="student-footer">
        <span>DaliNvest Financial Services · AZN</span>
        <span>Independent service, not affiliated with BHOS.</span>
      </footer>
    </div>
  );
}
