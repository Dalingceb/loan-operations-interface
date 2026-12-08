// Server-only: who may open the shared ledger. Import dynamically inside server handlers.

// Every loan and repayment is stored under the owner's user id, whoever enters it.
export const WORKSPACE_ID = "c476bda6-32b0-460a-a8de-07cbdd2aaeea";

export type Role = "owner" | "partner";
const members: Record<string, Role> = {
  "nullspectre97@gmail.com": "owner",
  "brilliancedlamini123456@gmail.com": "partner",
};

type Identity = { provider: string; identity_data?: Record<string, unknown> };

// Google must be the only way into the account, so a password sign-up with a
// member's address never grants access.
export function roleFor(identities: Identity[]): Role | null {
  if (!identities.length || identities.some((i) => i.provider !== "google")) return null;
  const email = String(identities[0]?.identity_data?.["email"] ?? "").toLowerCase();
  return members[email] ?? null;
}

export async function openWorkspace(userId: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw new Error("Unable to check your access. Please try again.");
  return { db, role: roleFor(data.user.identities ?? []) };
}
