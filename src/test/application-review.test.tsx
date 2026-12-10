import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({ rows: [] as unknown[], role: "owner" as string | null }));

vi.mock("@/components/loans/portfolio", () => ({
  usePortfolio: () => ({ userId: "manager", role: mocks.role }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/requests.functions", () => ({
  getRequestsForReview: async () => mocks.rows,
  getRequestDocument: vi.fn(),
  reviewRequest: vi.fn(),
}));

import { ApplicationReview } from "@/components/loans/application-review";

const base = {
  id: "aaaaaaaa-0000-4000-8000-000000000001",
  user_id: "s1",
  full_name: "Test Student",
  email: "s@example.com",
  student_id: "S-100",
  room: "214",
  phone: "+994501234567",
  amount: 100,
  duration_days: 30,
  purpose: "Food & groceries",
  repayment_plan: "Family support",
  custom_terms: false,
  custom_terms_reason: "",
  disbursement_method: "cash",
  bank_name: "",
  account_holder: "",
  account_number: "",
  status: "pending",
  decision_note: "",
  created_at: "2026-12-10T10:00:00Z",
};

function renderReview(onRecordLoan = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ApplicationReview onRecordLoan={onRecordLoan} />
    </QueryClientProvider>,
  );
  return onRecordLoan;
}
afterEach(() => {
  cleanup();
  mocks.role = "owner";
});

describe("Application review", () => {
  it("shows the number to look up in the group", async () => {
    mocks.rows = [base];
    renderReview();
    expect(await screen.findByText("Verification")).toBeTruthy();
    expect(screen.getAllByText("+994501234567").length).toBeGreaterThan(0);
    expect(screen.getByText("S-100")).toBeTruthy();
  });

  it("shows where to wire the money and flags a different account holder", async () => {
    mocks.rows = [
      {
        ...base,
        disbursement_method: "wire_transfer",
        bank_name: "Kapital Bank",
        account_holder: "Someone Else",
        account_number: "AZ21NABZ00000000137010001944",
      },
    ];
    renderReview();
    expect(await screen.findByText("AZ21NABZ00000000137010001944")).toBeTruthy();
    expect(screen.getByText(/Kapital Bank/)).toBeTruthy();
    expect(screen.getByText(/account holder's name differs/i)).toBeTruthy();
  });

  it("flags a student number reused by another account", async () => {
    mocks.rows = [base, { ...base, id: "bbbbbbbb-0000-4000-8000-000000000002", user_id: "s2" }];
    renderReview();
    expect(
      (
        await screen.findAllByText(
          /student number was used on an application from another account/i,
        )
      ).length,
    ).toBe(2);
  });

  it("turns an approval into a loan", async () => {
    mocks.rows = [{ ...base, status: "approved", decision_note: "Verified in group." }];
    const onRecordLoan = renderReview();
    fireEvent.click(await screen.findByRole("button", { name: "Approved" }));
    fireEvent.click(await screen.findByRole("button", { name: /record loan/i }));
    expect(onRecordLoan).toHaveBeenCalledWith(expect.objectContaining({ id: base.id }));
  });

  it("lets the partner approve and decline", async () => {
    mocks.role = "partner";
    mocks.rows = [base];
    renderReview();
    expect(await screen.findByRole("button", { name: /^approve$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^decline$/i })).toBeTruthy();
    expect(screen.queryByText(/read-only access/i)).toBeNull();
  });

  it("gives a member without a role read-only access", async () => {
    mocks.role = null;
    mocks.rows = [base];
    renderReview();
    expect(await screen.findByText(/read-only access/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^approve$/i })).toBeNull();
  });
});
