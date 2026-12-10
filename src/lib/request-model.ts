import { z } from "zod";

export const requestSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  student_id: z.string().trim().min(2).max(60),
  room: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(5).max(40),
  amount: z.number().positive().max(100000000),
  duration_days: z.number().int().min(1).max(365),
  purpose: z.string().trim().min(5).max(1000),
  repayment_plan: z.string().trim().min(5).max(2000),
  custom_terms: z.boolean(),
  custom_terms_reason: z.string().trim().max(1000),
  disbursement_method: z.enum(["cash", "wire_transfer"]),
  bhos_student_confirmed: z.literal(true, { error: "Requests are for BHOS students only." }),
  dorm_residency_confirmed: z.literal(true, { error: "You must reside in the Main Campus Dormitory." }),
  statement_path: z.string().min(1).max(300),
}).superRefine((data, ctx) => {
  if (!data.custom_terms && data.duration_days > 30)
    ctx.addIssue({ code: "custom", message: "Standard loans cannot exceed 30 days." });
  if (data.custom_terms && data.custom_terms_reason.length < 5)
    ctx.addIssue({ code: "custom", message: "Describe your requested custom terms." });
});

export const canReviewRequests = (role: string | null | undefined) => role === "owner";
export const requestEstimate = (amount: number) => Math.round(amount * 1.3 * 100) / 100;