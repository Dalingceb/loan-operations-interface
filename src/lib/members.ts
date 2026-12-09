export const workspaceMembers = {
  owner: { name: "Dalingcebo Dlamini", title: "Loan Manager" },
  partner: { name: "Brilliance Dlamini", title: "Partner" },
} as const;

export function memberForRole(role: "owner" | "partner" | null | undefined) {
  return role ? workspaceMembers[role] : workspaceMembers.partner;
}
