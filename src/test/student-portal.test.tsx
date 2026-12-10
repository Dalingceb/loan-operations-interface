import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  submitRequest: vi.fn(),
  getMyRequests: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("@/components/loans/portfolio", () => ({
  usePortfolio: () => ({ userId: "u1", authReady: true, role: null, email: "student@example.com" }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/requests.functions", () => ({
  submitRequest: mocks.submitRequest,
  getMyRequests: mocks.getMyRequests,
}));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: { signInWithOAuth: vi.fn() } } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signOut: vi.fn() },
    storage: { from: () => ({ upload: mocks.upload, remove: vi.fn() }) },
  },
}));

import { StudentPortal } from "@/components/loans/student-portal";

const IBAN = "AZ21NABZ00000000137010001944";
const statement = new File(["%PDF-1.4"], "statement.pdf", { type: "application/pdf" });

function renderPortal() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StudentPortal />
    </QueryClientProvider>,
  );
}
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const tick = (label: RegExp) => fireEvent.click(screen.getByLabelText(label));
const submit = () => fireEvent.click(screen.getByRole("button", { name: /submit request/i }));

function fillCommon() {
  type(/^Full name/, "Test Student");
  type(/^Dormitory room/, "214");
  type(/^Amount/, "100");
  type(/^Phone number/, "+994 50 123 45 67");
  type(/^Student number/, "S-100");
  type(/^Purpose/, "Food & groceries");
  type(/^Repayment source/, "Family support");
  tick(/I am a current BHOS student/);
  tick(/I reside in the Main Campus Dormitory/);
  tick(/I have read and accept the terms/);
}

beforeEach(() => {
  mocks.getMyRequests.mockResolvedValue([]);
  mocks.submitRequest.mockResolvedValue({ id: "abcdef12-0000-4000-8000-000000000000" });
  mocks.upload.mockResolvedValue({ error: null });
  vi.stubGlobal("crypto", { randomUUID: () => "11111111-1111-4111-8111-111111111111" });
  // jsdom cannot carry a chosen file through FormData, so hand the portal one directly.
  const original = FormData.prototype.get;
  vi.spyOn(FormData.prototype, "get").mockImplementation(function (this: FormData, name: string) {
    return name === "statement" ? statement : original.call(this, name);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Student request form", () => {
  it("shows every missing field at once and sends nothing", async () => {
    renderPortal();
    submit();
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.length).toBeGreaterThan(6);
    expect(mocks.submitRequest).not.toHaveBeenCalled();
  });

  it("offers the dropdown choices and no free-text purpose", () => {
    renderPortal();
    const purpose = screen.getByLabelText(/^Purpose/) as HTMLSelectElement;
    expect(purpose.tagName).toBe("SELECT");
    expect([...purpose.options].map((o) => o.text)).toContain("Food & groceries");
  });

  it("shows duration and terms fields only when custom terms are requested", () => {
    renderPortal();
    expect(screen.queryByLabelText(/^Duration/)).toBeNull();
    expect((screen.getByLabelText(/^Amount/) as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByLabelText(/Request custom terms/));
    expect(screen.getByLabelText(/^Duration/)).toBeTruthy();
    expect(screen.getByLabelText(/^Requested terms/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Request custom terms/));
    expect(screen.queryByLabelText(/^Duration/)).toBeNull();
  });

  it("asks for bank details only when the money is wired", () => {
    renderPortal();
    expect(screen.queryByLabelText(/^IBAN/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/Wire transfer/));
    expect(screen.getByLabelText(/^Bank name/)).toBeTruthy();
    expect(screen.getByLabelText(/^Account holder/)).toBeTruthy();
    expect(screen.getByLabelText(/^IBAN/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/^Cash/));
    expect(screen.queryByLabelText(/^IBAN/)).toBeNull();
  });

  it("blocks a mistyped Azerbaijani IBAN", async () => {
    renderPortal();
    fireEvent.click(screen.getByLabelText(/Wire transfer/));
    fillCommon();
    type(/^Bank name/, "Kapital Bank");
    type(/^Account holder/, "Test Student");
    type(/^IBAN/, IBAN.slice(0, -1) + "5");
    submit();
    expect(await screen.findByText(/Azerbaijani IBAN is not valid/)).toBeTruthy();
    expect(mocks.submitRequest).not.toHaveBeenCalled();
  });

  it("submits a cash request without bank details", async () => {
    renderPortal();
    fillCommon();
    submit();
    await waitFor(() => expect(mocks.submitRequest).toHaveBeenCalledTimes(1));
    const { data } = mocks.submitRequest.mock.calls[0]![0];
    expect(data).toMatchObject({
      purpose: "Food & groceries",
      repayment_plan: "Family support",
      disbursement_method: "cash",
      bank_name: "",
      account_holder: "",
      account_number: "",
      terms_accepted: true,
      bhos_student_confirmed: true,
      dorm_residency_confirmed: true,
      amount: 100,
      duration_days: 30,
    });
    expect(data.statement_path.startsWith("u1/")).toBe(true);
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("submits a wire request with a tidied account number", async () => {
    renderPortal();
    fireEvent.click(screen.getByLabelText(/Wire transfer/));
    fillCommon();
    type(/^Bank name/, "Kapital Bank");
    type(/^Account holder/, "Test Student");
    type(/^IBAN/, "az21 nabz 0000 0000 1370 1000 1944");
    submit();
    await waitFor(() => expect(mocks.submitRequest).toHaveBeenCalledTimes(1));
    expect(mocks.submitRequest.mock.calls[0]![0].data).toMatchObject({
      disbursement_method: "wire_transfer",
      bank_name: "Kapital Bank",
      account_holder: "Test Student",
      account_number: IBAN,
    });
  });

  it("locks the form while an earlier request is still pending", async () => {
    mocks.getMyRequests.mockResolvedValue([
      {
        id: "99999999-0000-4000-8000-000000000000",
        status: "pending",
        amount: 100,
        duration_days: 30,
        purpose: "Transport",
        disbursement_method: "cash",
        created_at: "2026-12-10T10:00:00Z",
        decision_note: "",
      },
    ]);
    renderPortal();
    expect(await screen.findByText(/Request under review/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: /submit request/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
