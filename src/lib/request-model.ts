import { z } from "zod";
import { STANDARD_LOAN } from "./lending-policy";

// Purposes are deliberately broad: a student never has to explain their circumstances,
// and nothing health-, family- or relationship-related is offered.
export const PURPOSES = [
  "Tuition & university fees",
  "Books & study materials",
  "Food & groceries",
  "Transport",
  "Phone & internet",
  "Clothing & essentials",
  "Dorm & room costs",
  "Business or side project",
  "Emergency expense",
  "Other",
] as const;

// Stored in the existing `repayment_plan` column.
export const REPAYMENT_SOURCES = [
  "Monthly allowance or stipend",
  "Family support",
  "Part-time work or income",
  "Business or side-hustle income",
  "Scholarship payment",
  "Savings",
  "Other",
] as const;

export const normalizeAccountNumber = (value: string) => value.replace(/[\s-]/g, "").toUpperCase();

// ISO 13616 mod-97 check, done in chunks so it never needs BigInt.
export function ibanChecksumValid(iban: string) {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

// Azerbaijani IBANs are checked strictly (AZ + 26 characters) so a typo cannot send money to
// the wrong account. Other accounts, such as an international student's home bank, are
// accepted as a plain 8-34 character account number or IBAN.
export function accountNumberError(raw: string) {
  const value = normalizeAccountNumber(raw);
  if (!/^[A-Z0-9]{8,34}$/.test(value))
    return "Enter your IBAN or account number (letters and numbers only).";
  if (value.startsWith("AZ") && (value.length !== 28 || !ibanChecksumValid(value)))
    return "That Azerbaijani IBAN is not valid. It should be AZ followed by 26 characters; check for typos.";
  return null;
}

const wireFields = ["bank_name", "account_holder", "account_number"] as const;

export const requestSchema = z
  .object({
    full_name: z.string().trim().min(2, "Enter your full name.").max(120),
    student_id: z.string().trim().min(2, "Enter your student number.").max(60),
    room: z.string().trim().min(1, "Enter your dormitory room.").max(60),
    phone: z.string().trim().min(5, "Enter the phone number you use in the dorm group.").max(40),
    amount: z.number().positive("Enter the amount you need.").max(100000000),
    duration_days: z.number().int("Duration must be a whole number of days.").min(1).max(365),
    purpose: z.enum(PURPOSES, { error: "Choose what the loan is for." }),
    repayment_plan: z.enum(REPAYMENT_SOURCES, { error: "Choose how you expect to repay." }),
    custom_terms: z.boolean(),
    custom_terms_reason: z.string().trim().max(1000),
    disbursement_method: z.enum(["cash", "wire_transfer"]),
    bank_name: z.string().trim().max(120),
    account_holder: z.string().trim().max(120),
    account_number: z.string().max(60).transform(normalizeAccountNumber),
    bhos_student_confirmed: z.literal(true, { error: "Requests are for BHOS students only." }),
    dorm_residency_confirmed: z.literal(true, {
      error: "Confirm that you live in the Main Campus Dormitory and are in the dorm group.",
    }),
    terms_accepted: z.literal(true, { error: "Accept the loan terms to continue." }),
    statement_path: z.string().min(1).max(300),
  })
  .superRefine((data, ctx) => {
    if (!data.custom_terms && data.duration_days > STANDARD_LOAN.maximumDays)
      ctx.addIssue({
        code: "custom",
        path: ["duration_days"],
        message: `Standard loans cannot exceed ${STANDARD_LOAN.maximumDays} days. Request custom terms for longer.`,
      });
    if (data.custom_terms && data.custom_terms_reason.length < 5)
      ctx.addIssue({
        code: "custom",
        path: ["custom_terms_reason"],
        message: "Describe the custom terms you are asking for.",
      });
    if (data.disbursement_method === "wire_transfer") {
      for (const field of wireFields)
        if (!data[field].trim())
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: "Add your bank details so we know where to send the money.",
          });
      const problem = data.account_number ? accountNumberError(data.account_number) : null;
      if (problem) ctx.addIssue({ code: "custom", path: ["account_number"], message: problem });
    }
  });

export type RequestInput = z.input<typeof requestSchema>;

// The ledger's own purpose list is shorter than the student's; map to the closest entry.
export function loanPurposeFor(purpose: string) {
  if (purpose === "Tuition & university fees" || purpose === "Books & study materials")
    return "Education";
  if (purpose === "Business or side project") return "Business";
  if (purpose === "Other") return "Other";
  return "Personal";
}

export const canReviewRequests = (role: string | null | undefined) =>
  role === "owner" || role === "partner";

export const requestEstimate = (amount: number) =>
  Math.round(amount * (1 + STANDARD_LOAN.interestRate / 100) * 100) / 100;

export function dueDateFrom(start: string, days: number) {
  const due = new Date(start + "T12:00:00Z");
  due.setUTCDate(due.getUTCDate() + days);
  return due.toISOString().slice(0, 10);
}

const sameName = (a: string, b: string) =>
  a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

type ReviewRow = {
  id: string;
  user_id: string;
  student_id: string;
  phone: string;
  full_name: string;
  account_holder?: string | null;
  disbursement_method: string;
};

// Flags for the manager's manual verification. They prompt a closer look; they never decide.
export function reviewFlags(request: ReviewRow, all: ReviewRow[]) {
  const digits = (v: string) => v.replace(/\D/g, "");
  const others = all.filter((r) => r.id !== request.id);
  const flags: string[] = [];
  if (
    request.disbursement_method === "wire_transfer" &&
    request.account_holder &&
    !sameName(request.account_holder, request.full_name)
  )
    flags.push("The account holder's name differs from the applicant's name.");
  if (
    others.some(
      (r) =>
        r.user_id !== request.user_id &&
        r.student_id.trim().toLowerCase() === request.student_id.trim().toLowerCase(),
    )
  )
    flags.push("This student number was used on an application from another account.");
  if (
    digits(request.phone).length >= 5 &&
    others.some((r) => r.user_id !== request.user_id && digits(r.phone) === digits(request.phone))
  )
    flags.push("This phone number was used on an application from another account.");
  return flags;
}
