ALTER TABLE public.loans
  ADD COLUMN overdue_rate numeric(6,3) NOT NULL DEFAULT 1 CHECK (overdue_rate >= 0 AND overdue_rate <= 100),
  ADD COLUMN overdue_frequency text NOT NULL DEFAULT 'daily' CHECK (overdue_frequency IN ('daily', 'weekly', 'monthly')),
  ADD COLUMN overdue_basis text NOT NULL DEFAULT 'outstanding_agreed_balance' CHECK (overdue_basis IN ('outstanding_agreed_balance', 'original_principal'));

UPDATE public.loans SET overdue_rate = overdue_daily_rate;

COMMENT ON COLUMN public.loans.overdue_daily_rate IS 'DEPRECATED: replaced by overdue_rate, overdue_frequency and overdue_basis';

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
  period_number integer := 1;
  charge_basis_date date := l.due_date;
  charge_period_end date;
  paid_before numeric;
  charge_base numeric;
BEGIN
  IF as_of <= l.due_date OR l.overdue_rate = 0 THEN
    RETURN contracted;
  END IF;

  charge_period_end := (l.due_date + CASE l.overdue_frequency
    WHEN 'daily' THEN interval '1 day'
    WHEN 'weekly' THEN interval '7 days'
    ELSE interval '1 month'
  END)::date;

  WHILE charge_period_end <= as_of LOOP
    SELECT coalesce(sum(amount), 0) INTO paid_before
    FROM public.repayments
    WHERE loan_id = l.id AND payment_date <= charge_basis_date;

    IF extra_payment_date IS NOT NULL AND extra_payment_date <= charge_basis_date THEN
      paid_before := paid_before + extra_payment_amount;
    END IF;

    IF l.overdue_basis = 'original_principal' THEN
      charge_base := CASE WHEN paid_before >= contracted THEN 0 ELSE l.principal END;
    ELSE
      charge_base := greatest(0, contracted - paid_before);
    END IF;

    charge := charge + charge_base * l.overdue_rate / 100;
    charge_basis_date := charge_period_end;
    period_number := period_number + 1;
    charge_period_end := (l.due_date + period_number * CASE l.overdue_frequency
      WHEN 'daily' THEN interval '1 day'
      WHEN 'weekly' THEN interval '7 days'
      ELSE interval '1 month'
    END)::date;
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