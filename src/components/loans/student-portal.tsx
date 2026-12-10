import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  GraduationCap,
  ArrowUpRight,
  ShieldCheck,
  LogOut,
  FileText,
  Check,
  Clock,
  KeyRound,
  Banknote,
  Landmark,
  UsersRound,
  Send,
  Lock,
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
  { icon: Send, title: "Request", text: "Fill in the form below. It takes about three minutes." },
  {
    icon: UsersRound,
    title: "Dorm check",
    text: "We confirm you in the dorm group, then check your student number and statement.",
  },
  {
    icon: Banknote,
    title: "Get funded",
    text: "Approved? Collect cash in the dorm or get a wire transfer.",
  },
];

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className={error ? "has-error" : undefined}>
      {label}
      {children}
      {hint && !error && <small>{hint}</small>}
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
  const [amount, setAmount] = useState("100");
  const [days, setDays] = useState("30");
  const [custom, setCustom] = useState(false);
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
  const dueOn = dueDateFrom(today, Number(days) || 0);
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
      duration_days: Number(days),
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
      setSuccess(
        `Request ${result.id.slice(0, 8).toUpperCase()} sent. Brilliance will check you in the dorm group and reply here.`,
      );
      form.reset();
      setAmount("100");
      setDays("30");
      setCustom(false);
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
            <div className="dorm-gate">
              <Lock size={13} /> Residents only
            </div>
            <div className="campus-label">
              <GraduationCap size={18} /> BHOS · MAIN CAMPUS DORMITORY
            </div>
            <h1>
              The dorm's own lender.
              <br />
              <span>By residents, for residents.</span>
            </h1>
            <p>
              Short student loans for the people who live where you live. We verify you through the
              dorm group, so there are no strangers and no forms to chase.
            </p>
            <ul className="dorm-facts">
              <li>
                <strong>{STANDARD_LOAN.maximumDays} days</strong>
                <span>standard term</span>
              </li>
              <li>
                <strong>{STANDARD_LOAN.interestRate}%</strong>
                <span>simple interest</span>
              </li>
              <li>
                <strong>1 person</strong>
                <span>reviews every request</span>
              </li>
            </ul>
          </div>
          <div className="keycard" aria-hidden="true">
            <div className="keycard-top">
              <KeyRound size={20} />
              <span>ACCESS · RESIDENTS</span>
            </div>
            <div className="keycard-chip" />
            <strong>Main Campus Dormitory</strong>
            <span>BHOS STUDENT COMMUNITY</span>
            <i />
          </div>
        </div>
      </section>

      <main className="student-main">
        <ol className="dorm-steps" aria-label="How it works">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="dorm-step-icon">
                <s.icon size={18} />
              </span>
              <div>
                <strong>
                  {i + 1}. {s.title}
                </strong>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="student-layout">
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
                      <strong>Sign in first</strong>
                      <p>
                        Your Google account is how Brilliance replies to you. It is not shown to
                        other students.
                      </p>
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
                      <strong>Your request is being reviewed</strong>
                      <p>
                        One request at a time. You can send a new one after Brilliance has decided
                        on request {pending.id.slice(0, 8).toUpperCase()}.
                      </p>
                    </div>
                    <Button type="button" variant="outline" onClick={() => setTab("history")}>
                      See status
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
                      <span>1</span>You, in the dorm
                    </h2>
                    <div className="student-form-grid">
                      <Field label="Full name" error={fieldErrors["full_name"]}>
                        <Input name="full_name" autoComplete="name" maxLength={120} />
                      </Field>
                      <Field label="Dormitory room" error={fieldErrors["room"]}>
                        <Input name="room" maxLength={60} placeholder="e.g. 214" />
                      </Field>
                      <Field
                        label="Phone number in the dorm group"
                        hint="The number you use in the dorm group. We find you there by this number."
                        error={fieldErrors["phone"]}
                      >
                        <Input name="phone" type="tel" autoComplete="tel" maxLength={40} />
                      </Field>
                      <Field
                        label="Student number"
                        hint="A second check only. Never shown to other students."
                        error={fieldErrors["student_id"]}
                      >
                        <Input name="student_id" maxLength={60} autoComplete="off" />
                      </Field>
                    </div>
                  </div>

                  <div className="student-card">
                    <h2>
                      <span>2</span>The loan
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
                          onChange={(e) => setAmount(e.target.value)}
                        />
                      </Field>
                      <Field label="Duration (days)" error={fieldErrors["duration_days"]}>
                        <Input
                          name="duration_days"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max={custom ? 365 : STANDARD_LOAN.maximumDays}
                          value={days}
                          onChange={(e) => setDays(e.target.value)}
                        />
                      </Field>
                      <Field
                        label="What is it for?"
                        hint="Pick the closest. You never need to explain."
                        error={fieldErrors["purpose"]}
                      >
                        <select name="purpose" defaultValue="">
                          <option value="" disabled>
                            Choose one…
                          </option>
                          {PURPOSES.map((p) => (
                            <option key={p}>{p}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="How will you repay?" error={fieldErrors["repayment_plan"]}>
                        <select name="repayment_plan" defaultValue="">
                          <option value="" disabled>
                            Choose one…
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
                        onChange={(e) => setCustom(e.target.checked)}
                      />
                      I would like to ask for custom terms (longer duration or a different rate)
                    </label>
                    {custom && (
                      <Field
                        label="What terms are you asking for?"
                        error={fieldErrors["custom_terms_reason"]}
                      >
                        <textarea name="custom_terms_reason" maxLength={1000} rows={2} />
                      </Field>
                    )}
                    {!custom && (
                      <div className="student-estimate">
                        <span>
                          You repay at {STANDARD_LOAN.interestRate}% simple interest, by{" "}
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
                      <span>3</span>Getting your money
                    </h2>
                    <div
                      className="method-choice"
                      role="radiogroup"
                      aria-label="How to receive the money"
                    >
                      <label className={method === "cash" ? "method-selected" : ""}>
                        <input
                          type="radio"
                          name="method"
                          checked={method === "cash"}
                          onChange={() => setMethod("cash")}
                        />
                        <Banknote size={20} />
                        <strong>Cash in the dorm</strong>
                        <small>Collect it from Brilliance once approved.</small>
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
                        <small>We send it straight to your bank account.</small>
                      </label>
                    </div>
                    {method === "wire_transfer" && (
                      <div className="student-form-grid">
                        <Field label="Bank name" error={fieldErrors["bank_name"]}>
                          <Input name="bank_name" maxLength={120} autoComplete="off" />
                        </Field>
                        <Field
                          label="Account holder"
                          hint="Must be your own name, exactly as on the account."
                          error={fieldErrors["account_holder"]}
                        >
                          <Input name="account_holder" maxLength={120} autoComplete="off" />
                        </Field>
                        <div className="student-wide">
                          <Field
                            label="IBAN or account number"
                            hint="Money is sent here only. Check every character."
                            error={fieldErrors["account_number"]}
                          >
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
                      <span>4</span>Proof and agreement
                    </h2>
                    <Field
                      label="Recent bank statement"
                      hint="PDF, JPG or PNG, up to 5 MB. Private to you and the review team."
                      error={fieldErrors["statement"]}
                    >
                      <input
                        className="student-file"
                        name="statement"
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                      />
                    </Field>
                    <label className="student-check">
                      <input name="bhos_student_confirmed" type="checkbox" />I am currently a BHOS
                      student.
                    </label>
                    {fieldErrors["bhos_student_confirmed"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["bhos_student_confirmed"]}
                      </small>
                    )}
                    <label className="student-check">
                      <input name="dorm_residency_confirmed" type="checkbox" />I live in the Main
                      Campus Dormitory and I am a member of the dorm group.
                    </label>
                    {fieldErrors["dorm_residency_confirmed"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["dorm_residency_confirmed"]}
                      </small>
                    )}
                    <div className="student-terms">
                      <strong>The terms, in plain words</strong>
                      <ul>
                        <li>
                          Standard loans are up to {STANDARD_LOAN.maximumDays} days at{" "}
                          {STANDARD_LOAN.interestRate}% simple interest, with no compounding.
                        </li>
                        <li>Pay in installments if you like. The rest is due on the due date.</li>
                        <li>
                          After the due date, late charges of {STANDARD_LOAN.overdueDailyRate}% a
                          day of the unpaid balance apply, unless other terms are agreed.
                        </li>
                        <li>
                          Approval is not payment. Final terms are confirmed with Brilliance before
                          any money moves.
                        </li>
                      </ul>
                    </div>
                    <label className="student-check">
                      <input name="terms_accepted" type="checkbox" />I have read these terms and
                      agree to them.
                    </label>
                    {fieldErrors["terms_accepted"] && (
                      <small role="alert" className="field-error">
                        {fieldErrors["terms_accepted"]}
                      </small>
                    )}
                    <Button type="submit" disabled={busy || locked}>
                      {busy ? "Sending…" : "Send my request"}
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
                    <p>Sign in to see your requests and decisions.</p>
                    <Button disabled={busy} onClick={() => void signIn()}>
                      Continue with Google
                    </Button>
                  </>
                ) : requests.isPending ? (
                  <p>Loading your requests…</p>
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
                    <h3>No requests yet</h3>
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
                        <li className="done">Sent</li>
                        <li className={r.status === "pending" ? "current" : "done"}>Dorm check</li>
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
                          Approval is not a disbursement. Brilliance will confirm the final loan
                          terms and how you will receive the money.
                        </small>
                      )}
                    </article>
                  ))
                )}
              </section>
            )}
          </section>

          <aside className="student-aside">
            <div className="aside-block">
              <h2>
                <UsersRound size={18} /> Why the dorm group?
              </h2>
              <p>
                Student numbers are personal, so they are not our main check. Everyone who lives in
                the dorm is already in the dorm group. Brilliance finds your number there, which
                proves you are one of us.
              </p>
            </div>
            <div className="student-term">
              <Clock />
              <div>
                <strong>Up to {STANDARD_LOAN.maximumDays} days</strong>
                <p>Standard term, with installments welcome.</p>
              </div>
            </div>
            <div className="student-term">
              <FileText />
              <div>
                <strong>{STANDARD_LOAN.interestRate}% simple interest</strong>
                <p>AZN 100 borrowed, AZN 130 repaid. No compounding during the agreed term.</p>
              </div>
            </div>
            <div className="student-term">
              <ShieldCheck />
              <div>
                <strong>Private by design</strong>
                <p>Your statement, number and bank details are seen only by the review team.</p>
              </div>
            </div>
            <div className="student-manager">
              <span>YOUR LOAN MANAGER</span>
              <strong>Brilliance Dlamini</strong>
              <p>Each request is reviewed by a person. Custom terms may be considered.</p>
            </div>
          </aside>
        </div>
      </main>
      <footer className="student-footer">
        <span>DaliNvest Financial Services · AZN</span>
        <span>Independent lending service. Not an official BHOS service.</span>
      </footer>
    </div>
  );
}
