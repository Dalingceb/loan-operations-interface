import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, ArrowUpRight, ShieldCheck, LogOut, FileText, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortfolio } from "./portfolio";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { getMyRequests, submitRequest } from "@/lib/requests.functions";
import { requestEstimate, requestSchema } from "@/lib/request-model";

export function StudentPortal() {
  const { userId, authReady, role } = usePortfolio();
  const [tab, setTab] = useState<"request" | "history">("request");
  const [amount, setAmount] = useState("100");
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const client = useQueryClient();
  const send = useServerFn(submitRequest);
  const load = useServerFn(getMyRequests);
  const requests = useQuery({ queryKey: ["my-requests", userId], queryFn: () => load(), enabled: !!userId });
  async function signIn() {
    setBusy(true); setError("");
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (result.error) setError(result.error.message);
    } catch { setError("Could not sign in. Please try again."); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("statement");
    setError(""); setSuccess("");
    if (!(file instanceof File) || file.size === 0) { setError("Add your bank statement."); return; }
    if (file.size > 5 * 1024 * 1024 || !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setError("Use a PDF, JPG or PNG bank statement up to 5 MB."); return;
    }
    const extension = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const parsed = requestSchema.safeParse({
      full_name: values.get("full_name"), student_id: values.get("student_id"), room: values.get("room"),
      phone: values.get("phone"), amount: Number(amount), duration_days: Number(values.get("duration_days")),
      purpose: values.get("purpose"), repayment_plan: values.get("repayment_plan"), custom_terms: custom,
      custom_terms_reason: values.get("custom_terms_reason") ?? "", disbursement_method: values.get("disbursement_method"),
      bhos_student_confirmed: values.get("bhos_student_confirmed") === "on",
      dorm_residency_confirmed: values.get("dorm_residency_confirmed") === "on", statement_path: path,
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check your request details."); return; }
    setBusy(true);
    let uploaded = false;
    try {
      const upload = await supabase.storage.from("application-documents").upload(path, file);
      if (upload.error) throw new Error("Your statement could not be uploaded. Please try again.");
      uploaded = true;
      const result = await send({ data: parsed.data });
      setSuccess(`Request ${result.id.slice(0, 8).toUpperCase()} submitted to Brilliance Dlamini.`);
      form.reset(); setAmount("100"); setCustom(false); setTab("history");
      await client.invalidateQueries({ queryKey: ["my-requests"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit your request.");
      if (uploaded) await supabase.storage.from("application-documents").remove([path]);
    } finally { setBusy(false); }
  }
  return <div className="student-page">
    <header className="student-header">
      <Link to="/" className="student-brand"><img src="/favicon.svg" alt="" /><span>DaliNvest<small>FINANCIAL SERVICES</small></span></Link>
      <div className="student-header-actions">
        <Button asChild variant="ghost"><Link to="/workspace">{role ? "Workspace" : "Staff access"}<ArrowUpRight /></Link></Button>
        {userId && <Button variant="ghost" size="icon" title="Sign out" aria-label="Sign out" onClick={async () => {
          await client.cancelQueries(); client.clear(); await supabase.auth.signOut();
        }}><LogOut /></Button>}
      </div>
    </header>
    <main className="student-main">
      <section className="student-heading">
        <div className="campus-label"><GraduationCap size={18} /> BHOS · MAIN CAMPUS DORMITORY</div>
        <h1>Student loans.<br />For our campus community.</h1>
        <p>DaliNvest Financial Services, exclusively for BHOS students living in the Main Campus Dormitory.</p>
      </section>
      <div className="student-layout">
        <section className="student-request-section">
          <div className="student-tabs" role="tablist" aria-label="Student portal">
            <Button variant="ghost" role="tab" aria-selected={tab === "request"} onClick={() => setTab("request")}>Request a loan</Button>
            <Button variant="ghost" role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>My requests {requests.data?.length ? `(${requests.data.length})` : ""}</Button>
          </div>
          {success && <div role="status" className="student-success"><Check size={18} />{success}</div>}
          {error && <p role="alert" className="text-destructive py-3">{error}</p>}
          {tab === "request" ? <form className="student-form" onSubmit={submit}>
            <h2>Your loan request</h2><p className="text-muted-foreground">Reviewed personally by Brilliance Dlamini, Loan Manager.</p>
            <fieldset disabled={busy}>
              <div className="student-form-grid">
                <label>Full name<Input name="full_name" autoComplete="name" required minLength={2} maxLength={120} /></label>
                <label>BHOS student ID<Input name="student_id" required minLength={2} maxLength={60} /></label>
                <label>Dormitory room<Input name="room" required maxLength={60} /></label>
                <label>Phone number<Input name="phone" type="tel" autoComplete="tel" required minLength={5} maxLength={40} /></label>
                <label>Amount (AZN)<Input name="amount" type="number" min="0.01" max="100000000" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></label>
                <label>Duration (days)<Input name="duration_days" type="number" min="1" max={custom ? 365 : 30} defaultValue="30" required /></label>
              </div>
              <label>Purpose<textarea name="purpose" required minLength={5} maxLength={1000} rows={2} /></label>
              <label>How will you repay?<textarea name="repayment_plan" required minLength={5} maxLength={2000} rows={2} /></label>
              <label>Preferred disbursement<select name="disbursement_method"><option value="cash">Cash</option><option value="wire_transfer">Wire transfer</option></select></label>
              <label className="student-check"><input type="checkbox" checked={custom} onChange={e => setCustom(e.target.checked)} />I would like to request custom terms</label>
              {custom && <label>Requested terms<textarea name="custom_terms_reason" required minLength={5} maxLength={1000} rows={2} /></label>}
              {!custom && <div className="student-estimate"><span>Total repayment at 30% simple interest</span><strong>AZN {requestEstimate(Number(amount) || 0).toFixed(2)}</strong></div>}
              <label>Valid bank statement<input className="student-file" name="statement" type="file" accept="application/pdf,image/jpeg,image/png" required /><small>PDF, JPG or PNG · up to 5 MB · private to you and the review team</small></label>
              <label className="student-check"><input name="bhos_student_confirmed" type="checkbox" required />I am currently a BHOS student.</label>
              <label className="student-check"><input name="dorm_residency_confirmed" type="checkbox" required />I reside in the Main Campus Dormitory.</label>
              <p className="student-consent">Approval is subject to student-ID, residence and bank-statement review. Final terms, including overdue charges, are agreed before disbursement.</p>
              {userId ? <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit loan request"}<ArrowUpRight /></Button> :
                <Button type="button" disabled={busy || !authReady} onClick={() => void signIn()}>{busy ? "Connecting…" : "Sign in with Google to submit"}<ArrowUpRight /></Button>}
            </fieldset>
          </form> : <section className="student-history">
            <h2>My requests</h2>
            {!userId ? <><p>Sign in to see your requests and decisions.</p><Button disabled={busy} onClick={() => void signIn()}>Continue with Google</Button></> :
              requests.isPending ? <p>Loading your requests…</p> : requests.error ? <><p role="alert">{requests.error.message}</p><Button variant="outline" onClick={() => void requests.refetch()}>Try again</Button></> :
                !requests.data?.length ? <div className="student-empty"><FileText /><h3>No requests yet</h3><Button variant="outline" onClick={() => setTab("request")}>Request a loan</Button></div> :
                  requests.data.map(r => <article key={r.id} className="student-request-item">
                    <div><strong>AZN {Number(r.amount).toFixed(2)}</strong><span className={`status status-${r.status === "pending" ? "active" : r.status === "approved" ? "paid-off" : "overdue"}`}>{r.status === "pending" ? "Pending review" : r.status === "approved" ? "Approved" : "Declined"}</span></div>
                    <p>{r.duration_days} days · {new Date(r.created_at).toLocaleDateString("en-GB")} · {r.id.slice(0, 8).toUpperCase()}</p>
                    <p>{r.purpose}</p>{r.decision_note && <p className="student-decision">{r.decision_note}</p>}
                    {r.status === "approved" && <small>Approval is not a disbursement. Brilliance will confirm the final loan terms and payment arrangements.</small>}
                  </article>)}
          </section>}
        </section>
        <aside className="student-aside">
          <div className="campus-seal"><GraduationCap size={48} /><strong>BHOS</strong><span>STUDENT COMMUNITY</span></div>
          <h2>A small community.<br />A personal approach.</h2>
          <div className="student-term"><Clock /><div><strong>Up to 30 days</strong><p>Standard term, with installments welcome.</p></div></div>
          <div className="student-term"><FileText /><div><strong>30% simple interest</strong><p>AZN 100 borrowed → AZN 130 repaid. No compounding during the agreed term.</p></div></div>
          <div className="student-term"><ShieldCheck /><div><strong>Private review</strong><p>Your bank statement and student details are not shared with other students.</p></div></div>
          <div className="student-manager"><span>YOUR LOAN MANAGER</span><strong>Brilliance Dlamini</strong><p>Each request is reviewed individually. Custom terms may be considered.</p></div>
        </aside>
      </div>
    </main>
    <footer className="student-footer"><span>DaliNvest Financial Services · AZN</span><span>Independent lending service. Not an official BHOS service.</span></footer>
  </div>;
}