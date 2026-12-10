import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canReviewRequests, requestSchema } from "./request-model";

export const getMyRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase
      .from("loan_requests")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (result.error) throw new Error("Unable to load your requests. Please try again.");
    return result.data;
  });

export const submitRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(requestSchema)
  .handler(async ({ data, context }) => {
    if (!data.statement_path.startsWith(context.userId + "/"))
      throw new Error("Upload your own bank statement.");
    const { data: document, error: documentError } = await context.supabase.storage
      .from("application-documents")
      .createSignedUrl(data.statement_path, 60);
    if (documentError || !document)
      throw new Error("Upload a valid bank statement before submitting.");
    const email = context.claims["email"];
    if (typeof email !== "string") throw new Error("A verified account email is required.");
    const pending = await context.supabase
      .from("loan_requests")
      .select("id")
      .eq("user_id", context.userId)
      .eq("status", "pending")
      .limit(1);
    if (pending.data?.length)
      throw new Error(
        "You already have a request under review. Wait for the decision before sending another.",
      );
    // Bank details are only kept when the money is to be wired.
    const wire = data.disbursement_method === "wire_transfer";
    const result = await context.supabase
      .from("loan_requests")
      .insert({
        ...data,
        bank_name: wire ? data.bank_name : "",
        account_holder: wire ? data.account_holder : "",
        account_number: wire ? data.account_number : "",
        user_id: context.userId,
        email,
      })
      .select("id")
      .single();
    if (result.error?.code === "23505")
      throw new Error(
        "You already have a request under review. Wait for the decision before sending another.",
      );
    if (result.error) throw new Error("Could not submit your request. Please try again.");
    return result.data;
  });

export const getRequestsForReview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { openWorkspace } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!role) throw new Error("This page is for workspace members only.");
    const result = await db
      .from("loan_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (result.error) throw new Error("Unable to load applications.");
    return result.data;
  });

export const reviewRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      status: z.enum(["approved", "declined"]),
      decision_note: z.string().trim().min(5).max(1000),
      eligibility_reviewed: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    const { openWorkspace } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!canReviewRequests(role))
      throw new Error("Only Brilliance Dlamini, the loan manager, may decide applications.");
    const result = await db
      .from("loan_requests")
      .update({
        status: data.status,
        decision_note: data.decision_note,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (result.error || !result.data)
      throw new Error("This request was already reviewed or could not be saved.");
    return result.data;
  });

export const getRequestDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ data, context }) => {
    const { openWorkspace } = await import("./workspace.server");
    const { db, role } = await openWorkspace(context.userId);
    if (!role) throw new Error("Workspace access required.");
    const request = await db
      .from("loan_requests")
      .select("statement_path")
      .eq("id", data.id)
      .single();
    if (request.error) throw new Error("Request not found.");
    const signed = await db.storage
      .from("application-documents")
      .createSignedUrl(request.data.statement_path, 120);
    if (signed.error || !signed.data) throw new Error("Unable to open this document.");
    // Return only the path; keep browser-facing URLs on the browser's configured backend origin.
    const url = new URL(signed.data.signedUrl);
    return { path: url.pathname + url.search };
  });
