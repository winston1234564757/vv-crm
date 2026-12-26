-- In-App сповіщення для персоналу CRM (замовлення з сайту, Trade-In, ремонти, Care-заявки, низькі залишки)

CREATE TABLE IF NOT EXISTS public.staff_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('shop_order', 'trade_in', 'shop_repair', 'care_request', 'new_repair', 'low_stock')),
  title text NOT NULL,
  body text NOT NULL,
  href text NOT NULL,
  entity_type text,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_notifications_created_at
  ON public.staff_notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS public.staff_notification_reads (
  notification_id uuid NOT NULL REFERENCES public.staff_notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_notification_reads_user
  ON public.staff_notification_reads (user_id, read_at DESC);

ALTER TABLE public.staff_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can view staff notifications" ON public.staff_notifications;
CREATE POLICY "Staff can view staff notifications"
  ON public.staff_notifications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager', 'technician', 'sales')
    )
  );

DROP POLICY IF EXISTS "Staff can view own notification reads" ON public.staff_notification_reads;
CREATE POLICY "Staff can view own notification reads"
  ON public.staff_notification_reads
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Staff can mark notifications read" ON public.staff_notification_reads;
CREATE POLICY "Staff can mark notifications read"
  ON public.staff_notification_reads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager', 'technician', 'sales')
    )
  );

DROP POLICY IF EXISTS "Staff can delete own notification reads" ON public.staff_notification_reads;
CREATE POLICY "Staff can delete own notification reads"
  ON public.staff_notification_reads
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.mark_all_staff_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = v_uid
      AND profiles.role IN ('owner', 'manager', 'technician', 'sales')
  ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  INSERT INTO public.staff_notification_reads (notification_id, user_id)
  SELECT n.id, v_uid
  FROM public.staff_notifications n
  WHERE NOT EXISTS (
    SELECT 1 FROM public.staff_notification_reads r
    WHERE r.notification_id = n.id
      AND r.user_id = v_uid
  )
  ON CONFLICT (notification_id, user_id) DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'staff_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_notifications;
  END IF;
END $$;
