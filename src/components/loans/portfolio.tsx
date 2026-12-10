import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getPortfolio } from "@/lib/loans.functions";
import { type Loan, type Repayment } from "@/lib/loan-model";
const Context = createContext<{
  loans: Loan[];
  payments: Repayment[];
  userId: string | null;
  email: string;
  authReady: boolean;
  role: "owner" | "partner" | null | undefined;
  loading: boolean;
  error: string;
  refresh: () => void;
} | null>(null);
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ id: string; email: string } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const client = useQueryClient();
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(
        data.session ? { id: data.session.user.id, email: data.session.user.email ?? "" } : null,
      );
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSession(s ? { id: s.user.id, email: s.user.email ?? "" } : null);
      if (event === "SIGNED_OUT") client.removeQueries({ queryKey: ["portfolio"] });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);
  const query = useQuery({
    queryKey: ["portfolio", session?.id],
    queryFn: () => getPortfolio(),
    enabled: !!session,
  });
  return (
    <Context.Provider
      value={{
        loans: session
          ? (query.data?.loans ?? []).map((loan) => ({
              ...loan,
              overdue_frequency: loan.overdue_frequency as Loan["overdue_frequency"],
              overdue_basis: loan.overdue_basis as Loan["overdue_basis"],
            }))
          : [],
        payments: session ? (query.data?.payments ?? []) : [],
        userId: session?.id ?? null,
        email: session?.email ?? "",
        authReady,
        role: query.data?.role,
        loading: !!session && query.isPending,
        error: query.error?.message ?? "",
        refresh: () => {
          void client.invalidateQueries({ queryKey: ["portfolio"] });
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function usePortfolio() {
  const context = useContext(Context);
  if (!context) throw new Error("Portfolio provider missing");
  return context;
}
