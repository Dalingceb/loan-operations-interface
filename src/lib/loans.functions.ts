import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getPortfolio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [loans, payments] = await Promise.all([
      context.supabase.from("loans").select("*").order("created_at", { ascending: false }),
      context.supabase.from("repayments").select("*").order("payment_date", { ascending: false }),
    ]);
    if (loans.error || payments.error)
      throw new Error("Unable to load your portfolio. Please try again.");
    return { loans: loans.data ?? [], payments: payments.data ?? [] };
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
      })
      .refine((d) => d.due_date >= d.start_date, { message: "Due date must follow start date" }),
  )
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("loans")
      .insert({ ...data, user_id: context.userId })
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
    const result = await context.supabase
      .from("repayments")
      .insert({ ...data, user_id: context.userId })
      .select()
      .single();
    if (result.error)
      throw new Error("Could not record payment. Check the outstanding balance and try again.");
    return result.data;
  });
