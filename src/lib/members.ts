export const workspaceMembers = {
  owner: { title: "Loan Manager" },
  partner: { title: "Partner" },
} as const;

export function memberForRole(role: "owner" | "partner" | null | undefined) {
  return role ? workspaceMembers[role] : workspaceMembers.owner;
}
