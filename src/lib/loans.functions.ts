import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loanPolicyError } from "@/lib/lending-policy";
export const getPortfolio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { openWorkspace, WORKSPACE_ID } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!role) return { role, loans: [], payments: [] };
    const [loans, payments] = await Promise.all([
      db
        .from("loans")
        .select("*")
        .eq("user_id", WORKSPACE_ID)
        .order("created_at", { ascending: false }),
      db
        .from("repayments")
        .select("*")
        .eq("user_id", WORKSPACE_ID)
        .order("payment_date", { ascending: false }),
    ]);
    if (loans.error || payments.error)
      throw new Error("Unable to load your portfolio. Please try again.");
    return { role, loans: loans.data ?? [], payments: payments.data ?? [] };
  });
export const createLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        borrower: z.string().trim().min(1).max(120),
        email: z.union([z.email(), z.literal("")]),
        principal: z.number().positive().max(100000000),
        annual_rate: z.number().min(0).max(100),
        term_months: z.number().int().min(1).max(120),
        start_date: z.iso.date(),
        due_date: z.iso.date(),
        purpose: z.string().max(100),
        overdue_rate: z.number().min(0).max(100),
        overdue_frequency: z.enum(["daily", "weekly", "monthly"]),
        overdue_basis: z.enum(["outstanding_agreed_balance", "original_principal"]),
        student_residency_confirmed: z.boolean(),
        bank_statement_reviewed: z.boolean(),
        background_check_notes: z.string().max(2000),
        disbursement_method: z.enum(["cash", "wire_transfer"]),
        custom_terms: z.boolean(),
        custom_terms_reason: z.string().max(1000),
      })
      .refine((d) => d.due_date >= d.start_date, { message: "Due date must follow start date" })
      .superRefine((d, ctx) => {
        const message = loanPolicyError(d);
        if (message) ctx.addIssue({ code: "custom", message });
      }),
  )
  .handler(async ({ data, context }) => {
    const { openWorkspace, WORKSPACE_ID } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!role) throw new Error("You do not have access to this workspace.");
    const result = await db
      .from("loans")
      .insert({ ...data, user_id: WORKSPACE_ID })
      .select()
      .single();
    if (result.error) throw new Error("Could not save the loan. Please try again.");
    return result.data;
  });
export const recordRepayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      loan_id: z.uuid(),
      amount: z.number().positive(),
      payment_date: z.iso.date(),
      note: z.string().max(500),
    }),
  )
  .handler(async ({ data, context }) => {
    const { openWorkspace, WORKSPACE_ID } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!role) throw new Error("You do not have access to this workspace.");
    const result = await db
      .from("repayments")
      .insert({ ...data, user_id: WORKSPACE_ID })
      .select()
      .single();
    if (result.error)
      throw new Error("Could not record payment. Check the outstanding balance and try again.");
    return result.data;
  });
export const deleteLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const { openWorkspace, WORKSPACE_ID } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (role !== "owner") throw new Error("Only the loan manager can delete loans.");
    // Repayments are removed with the loan by the database cascade.
    const result = await db.from("loans").delete().eq("id", data.id).eq("user_id", WORKSPACE_ID);
    if (result.error) throw new Error("Could not delete the loan. Please try again.");
  });
