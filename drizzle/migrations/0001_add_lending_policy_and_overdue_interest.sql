ALTER TABLE public.loans
  ADD COLUMN overdue_daily_rate numeric(6,3) NOT NULL DEFAULT 1 CHECK (overdue_daily_rate >= 0 AND overdue_daily_rate <= 100),
  ADD COLUMN student_residency_confirmed boolean NOT NULL DEFAULT false,
  ADD COLUMN bank_statement_reviewed boolean NOT NULL DEFAULT false,
  ADD COLUMN background_check_notes text NOT NULL DEFAULT '',
  ADD COLUMN disbursement_method text NOT NULL DEFAULT 'cash' CHECK (disbursement_method IN ('cash', 'wire_transfer')),
  ADD COLUMN custom_terms boolean NOT NULL DEFAULT false,
  ADD COLUMN custom_terms_reason text NOT NULL DEFAULT '',
  ADD CONSTRAINT standard_loan_terms CHECK (custom_terms OR (annual_rate = 30 AND due_date > start_date AND due_date <= start_date + 30)),
  ADD CONSTRAINT custom_loan_reason CHECK (NOT custom_terms OR length(trim(custom_terms_reason)) >= 5),
  ADD CONSTRAINT loan_eligibility_confirmed CHECK (student_residency_confirmed AND bank_statement_reviewed);

CREATE OR REPLACE FUNCTION public.loan_total_due(
  l public.loans,
  as_of date,
  extra_payment_amount numeric DEFAULT 0,
  extra_payment_date date DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  contracted numeric := round(l.principal * (1 + l.annual_rate / 100), 2);
  charge numeric := 0;
  charge_day date := l.due_date + 1;
  paid_before numeric;
  outstanding numeric;
BEGIN
  IF as_of <= l.due_date THEN
    RETURN contracted;
  END IF;

  WHILE charge_day <= as_of LOOP
    SELECT coalesce(sum(amount), 0) INTO paid_before
    FROM public.repayments
    WHERE loan_id = l.id AND payment_date < charge_day;

    IF extra_payment_date IS NOT NULL AND extra_payment_date < charge_day THEN
      paid_before := paid_before + extra_payment_amount;
    END IF;

    outstanding := greatest(0, contracted - paid_before);
    charge := charge + outstanding * l.overdue_daily_rate / 100;
    charge_day := charge_day + 1;
  END LOOP;

  RETURN round(contracted + charge, 2);
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_repayment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  l public.loans;
  paid numeric;
  total numeric;
  effective_date date := greatest(current_date, NEW.payment_date);
BEGIN
  SELECT * INTO l FROM public.loans
  WHERE id = NEW.loan_id AND user_id = NEW.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan not found';
  END IF;
  IF NEW.payment_date > current_date THEN
    RAISE EXCEPTION 'Payment date cannot be in the future';
  END IF;
  IF NEW.payment_date < l.start_date THEN
    RAISE EXCEPTION 'Payment date cannot precede disbursement';
  END IF;

  SELECT coalesce(sum(amount), 0) + NEW.amount INTO paid
  FROM public.repayments
  WHERE loan_id = NEW.loan_id;

  total := public.loan_total_due(l, effective_date, NEW.amount, NEW.payment_date);
  IF paid - total > 0.001 THEN
    RAISE EXCEPTION 'Payment exceeds outstanding balance';
  END IF;
  RETURN NEW;
END;
$$;