CREATE TABLE public.loan_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 full_name text NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
 email text NOT NULL,
 student_id text NOT NULL CHECK (length(student_id) BETWEEN 2 AND 60),
 room text NOT NULL CHECK (length(room) BETWEEN 1 AND 60),
 phone text NOT NULL CHECK (length(phone) BETWEEN 5 AND 40),
 amount numeric NOT NULL CHECK (amount > 0 AND amount <= 100000000),
 duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 365),
 purpose text NOT NULL CHECK (length(purpose) BETWEEN 5 AND 1000),
 repayment_plan text NOT NULL CHECK (length(repayment_plan) BETWEEN 5 AND 2000),
 custom_terms boolean NOT NULL DEFAULT false,
 custom_terms_reason text NOT NULL DEFAULT '',
 disbursement_method text NOT NULL CHECK (disbursement_method IN ('cash','wire_transfer')),
 bhos_student_confirmed boolean NOT NULL CHECK (bhos_student_confirmed),
 dorm_residency_confirmed boolean NOT NULL CHECK (dorm_residency_confirmed),
 statement_path text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
 decision_note text NOT NULL DEFAULT '',
 reviewed_by uuid,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (custom_terms OR duration_days <= 30),
 CHECK (NOT custom_terms OR length(trim(custom_terms_reason)) >= 5)
);
GRANT SELECT ON public.loan_requests TO authenticated;
GRANT INSERT (user_id, full_name, email, student_id, room, phone, amount, duration_days, purpose, repayment_plan, custom_terms, custom_terms_reason, disbursement_method, bhos_student_confirmed, dorm_residency_confirmed, statement_path) ON public.loan_requests TO authenticated;
GRANT ALL ON public.loan_requests TO service_role;
ALTER TABLE public.loan_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own requests" ON public.loan_requests FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Students submit own requests" ON public.loan_requests FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND decision_note = '' AND statement_path LIKE (select auth.uid())::text || '/%');
CREATE INDEX loan_requests_user_created_idx ON public.loan_requests(user_id, created_at DESC);
CREATE INDEX loan_requests_status_created_idx ON public.loan_requests(status, created_at DESC);
CREATE POLICY "Students upload application documents" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'application-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Students read own application documents" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'application-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Students remove unsubmitted documents" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'application-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text AND NOT EXISTS (SELECT 1 FROM public.loan_requests r WHERE r.statement_path = name));