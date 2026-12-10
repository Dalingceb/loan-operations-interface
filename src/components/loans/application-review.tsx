import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Check, X, HandCoins, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortfolio } from "./portfolio";
import { getRequestsForReview, getRequestDocument, reviewRequest } from "@/lib/requests.functions";
import { canReviewRequests, reviewFlags } from "@/lib/request-model";

export type ReviewRequest = Awaited<ReturnType<typeof getRequestsForReview>>[number];

export function ApplicationReview({ onRecordLoan }: { onRecordLoan: (r: ReviewRequest) => void }) {
  const { role, userId } = usePortfolio();
  const load = useServerFn(getRequestsForReview);
  const review = useServerFn(reviewRequest);
  const document = useServerFn(getRequestDocument);
  const client = useQueryClient();
  const [filter, setFilter] = useState("pending");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});
  const requests = useQuery({
    queryKey: ["request-review", userId],
    queryFn: () => load(),
    enabled: !!role,
  });
  async function decide(id: string, status: "approved" | "declined", form: HTMLFormElement) {
    const values = new FormData(form);
    if (!form.reportValidity()) return;
    setBusy(id);
    setError("");
    try {
      await review({
        data: {
          id,
          status,
          decision_note: String(values.get("decision_note") ?? ""),
          eligibility_reviewed: true,
        },
      });
      await client.invalidateQueries({ queryKey: ["request-review"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the decision.");
    } finally {
      setBusy("");
    }
  }
  const all = requests.data ?? [];
  return (
    <section className="application-review">
      <div className="student-tabs" aria-label="Application status">
        {["pending", "approved", "declined", "all"].map((s) => (
          <Button key={s} variant="ghost" aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s === "pending" ? "Pending review" : s[0]?.toUpperCase() + s.slice(1)}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive py-3">
          {error}
        </p>
      )}
      {!canReviewRequests(role) && (
        <p className="py-4 text-muted-foreground">
          Brilliance Dlamini makes approval and rejection decisions. You have read-only access.
        </p>
      )}
      {requests.isPending ? (
        <p className="py-6">Loading applications…</p>
      ) : requests.error ? (
        <>
          <p role="alert">{requests.error.message}</p>
          <Button onClick={() => void requests.refetch()}>Try again</Button>
        </>
      ) : (
        all
          .filter((r) => filter === "all" || r.status === filter)
          .map((r) => {
            const flags = reviewFlags(r, all);
            return (
              <article key={r.id} className="application-item">
                <header>
                  <div>
                    <h2>{r.full_name}</h2>
                    <p>Main Campus Dormitory, room {r.room}</p>
                  </div>
                  <strong>AZN {Number(r.amount).toFixed(2)}</strong>
                </header>
                <div className="verify-box">
                  <strong>Verify in the dorm group</strong>
                  <br />
                  Search for <b>{r.phone}</b> in the group member list. The applicant gave the name{" "}
                  <b>{r.full_name}</b>.
                  <br />
                  Second check: student number <b>{r.student_id}</b>
                </div>
                {flags.length > 0 && (
                  <div className="review-flags" role="note">
                    <strong>
                      <TriangleAlert size={13} className="inline -mt-0.5" /> Look closer
                    </strong>
                    <ul>
                      {flags.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <dl className="application-details">
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      {r.email}
                      <br />
                      {r.phone}
                    </dd>
                  </div>
                  <div>
                    <dt>Requested terms</dt>
                    <dd>
                      {r.duration_days} days · {r.custom_terms ? "Custom" : "30% simple interest"}
                      <br />
                      {r.disbursement_method === "cash" ? "Cash in the dorm" : "Wire transfer"}
                    </dd>
                  </div>
                  <div>
                    <dt>Submitted</dt>
                    <dd>
                      {new Date(r.created_at).toLocaleDateString("en-GB")} ·{" "}
                      {r.id.slice(0, 8).toUpperCase()}
                    </dd>
                  </div>
                </dl>
                {r.disbursement_method === "wire_transfer" && (
                  <div className="bank-box">
                    <strong>Send the money to</strong>
                    <br />
                    Bank: {r.bank_name}
                    <br />
                    Account holder: {r.account_holder}
                    <br />
                    IBAN / account: <code>{r.account_number}</code>
                  </div>
                )}
                <p>
                  <strong>Purpose:</strong> {r.purpose}
                </p>
                <p>
                  <strong>Repays from:</strong> {r.repayment_plan}
                </p>
                {r.custom_terms && (
                  <p>
                    <strong>Custom terms:</strong> {r.custom_terms_reason}
                  </p>
                )}
                <Button
                  variant="outline"
                  disabled={busy === r.id}
                  onClick={async () => {
                    setBusy(r.id);
                    setError("");
                    try {
                      const result = await document({ data: { id: r.id } });
                      setLinks((prev) => ({
                        ...prev,
                        [r.id]: `${import.meta.env["VITE_SUPABASE_URL"]}${result.path}`,
                      }));
                    } catch {
                      setError("Could not open this bank statement.");
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  <FileText />
                  Prepare bank statement
                </Button>
                {links[r.id] && (
                  <a
                    className="text-primary underline ml-3"
                    href={links[r.id]}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open private statement (expires in 2 minutes)
                  </a>
                )}
                {r.status === "pending" && canReviewRequests(role) ? (
                  <form className="application-decision" onSubmit={(e) => e.preventDefault()}>
                    <label>
                      Decision note (visible to student)
                      <textarea
                        name="decision_note"
                        minLength={5}
                        maxLength={1000}
                        required
                        rows={2}
                      />
                    </label>
                    <label className="student-check">
                      <input type="checkbox" required />I found this person in the dorm group and
                      checked their student number and bank statement.
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={busy === r.id}
                        onClick={(e) => {
                          const form = e.currentTarget.form;
                          if (form) void decide(r.id, "approved", form);
                        }}
                      >
                        <Check />
                        Approve request
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={busy === r.id}
                        onClick={(e) => {
                          const form = e.currentTarget.form;
                          if (form) void decide(r.id, "declined", form);
                        }}
                      >
                        <X />
                        Decline request
                      </Button>
                    </div>
                    <small>
                      Approval does not create a loan or send money. Use "Record loan" afterwards,
                      once final terms are agreed.
                    </small>
                  </form>
                ) : (
                  <>
                    <p className="student-decision">
                      {r.status.toUpperCase()}
                      {r.decision_note ? ` · ${r.decision_note}` : ""}
                    </p>
                    {r.status === "approved" && (
                      <Button className="mt-3" onClick={() => onRecordLoan(r)}>
                        <HandCoins />
                        Record loan from this request
                      </Button>
                    )}
                  </>
                )}
              </article>
            );
          })
      )}
      {requests.data && !all.some((r) => filter === "all" || r.status === filter) && (
        <div className="empty-state">
          <FileText />
          <h3>No applications here</h3>
          <p>Student requests will appear here for review.</p>
        </div>
      )}
    </section>
  );
}
