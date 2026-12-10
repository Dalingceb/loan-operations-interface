export const workspaceMembers = {
  owner: { name: "Brilliance Dlamini", title: "Loan Manager" },
  partner: { name: "Dalingcebo Dlamini", title: "Partner" },
} as const;

export function memberForRole(role: "owner" | "partner" | null | undefined) {
  return role ? workspaceMembers[role] : workspaceMembers.owner;
}
