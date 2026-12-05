-- Next-gen storefront promo engine:
-- 1. Акційні поля, CHECK-обмеження та часткові індекси для featured-вітрини на devices / accessories.
-- 2. Поля знижок та партнера у client_orders.
-- 3. Таблиця банерів вітрини shop_banners.
-- 4. Таблиця промокодів shop_promotions + взаємний захист унікальності з public.partners.
-- 5. Таблиця комплектів (бандлів) shop_bundles.
-- 6. Таблиця заявок на Trade-In trade_in_requests.
-- 7. Таблиця та атомарна RPC rate-limiting публічних маршрутів check_public_rate_limit (лише service_role).
-- 8. RLS для owner/manager (з оптимізацією (SELECT auth.uid())) і нульовим доступом для anon.

-- ============================================================
-- 1. DEVICES & ACCESSORIES: PROMO FIELDS, CONSTRAINTS & INDEXES
-- ============================================================
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS old_price integer,
  ADD COLUMN IF NOT EXISTS promo_badge text,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

ALTER TABLE public.devices
  DROP CONSTRAINT IF EXISTS devices_old_price_gt_price;
ALTER TABLE public.devices
  ADD CONSTRAINT devices_old_price_gt_price
  CHECK (old_price IS NULL OR old_price > price);

CREATE INDEX IF NOT EXISTS idx_devices_featured_shop
  ON public.devices (created_at DESC)
  WHERE is_visible = true AND status = 'in_stock' AND is_featured = true;

ALTER TABLE public.accessories
  ADD COLUMN IF NOT EXISTS old_price integer,
  ADD COLUMN IF NOT EXISTS promo_badge text,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

ALTER TABLE public.accessories
  DROP CONSTRAINT IF EXISTS accessories_old_price_gt_price;
ALTER TABLE public.accessories
  ADD CONSTRAINT accessories_old_price_gt_price
  CHECK (old_price IS NULL OR old_price > price);

CREATE INDEX IF NOT EXISTS idx_accessories_featured_shop
  ON public.accessories (created_at DESC)
  WHERE is_visible = true AND status = 'active' AND is_featured = true;

-- ============================================================
-- 2. CLIENT ORDERS: PARTNER & DISCOUNT BREAKDOWN
-- ============================================================
ALTER TABLE public.client_orders
  ADD COLUMN IF NOT EXISTS partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subtotal_amount integer NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  ADD COLUMN IF NOT EXISTS bundle_discount_amount integer NOT NULL DEFAULT 0 CHECK (bundle_discount_amount >= 0),
  ADD COLUMN IF NOT EXISTS discount_amount integer NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  ADD COLUMN IF NOT EXISTS promo_applied_at_sale boolean NOT NULL DEFAULT false;

-- ============================================================
-- 3. SHOP BANNERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.shop_banners (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot               text NOT NULL CHECK (slot IN ('top_bar', 'hero', 'catalog_inline', 'cart_nudge')),
  title              text NOT NULL,
  subtitle           text,
  badge_text         text,
  cta_label          text,
  cta_href           text,
  secondary_cta_label text,
  secondary_cta_href text,
  image_url          text,
  mobile_image_url   text,
  theme              text NOT NULL DEFAULT 'inverse' CHECK (theme IN ('inverse', 'accent', 'surface', 'warning')),
  promo_code         text,
  target_category    text NOT NULL DEFAULT 'all' CHECK (target_category IN ('all', 'devices', 'accessories', 'services')),
  priority           integer NOT NULL DEFAULT 100,
  is_active          boolean NOT NULL DEFAULT true,
  starts_at          timestamptz,
  ends_at            timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_banners_dates_valid CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_shop_banners_active_slot
  ON public.shop_banners (slot, priority ASC, created_at DESC)
  WHERE is_active = true;

DROP TRIGGER IF EXISTS set_updated_at_shop_banners ON public.shop_banners;
CREATE TRIGGER set_updated_at_shop_banners
  BEFORE UPDATE ON public.shop_banners
  FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

-- ============================================================
-- 4. SHOP PROMOTIONS & CROSS-TABLE CODE UNIQUENESS WITH PARTNERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.shop_promotions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL,
  title               text NOT NULL,
  description         text,
  discount_type       text NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value      integer NOT NULL CHECK (discount_value > 0),
  min_order_amount    integer NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount integer CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  applies_to          text NOT NULL DEFAULT 'all' CHECK (applies_to IN ('all', 'devices', 'accessories')),
  usage_limit         integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count          integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_public           boolean NOT NULL DEFAULT false,
  is_active           boolean NOT NULL DEFAULT true,
  starts_at           timestamptz,
  ends_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_promotions_percent_cap CHECK (discount_type <> 'percent' OR discount_value <= 100),
  CONSTRAINT shop_promotions_dates_valid CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS shop_promotions_code_unique
  ON public.shop_promotions (UPPER(BTRIM(code)));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.partners
    GROUP BY UPPER(BTRIM(promo_code))
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS partners_promo_code_unique
      ON public.partners (UPPER(BTRIM(promo_code)));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.normalize_and_guard_shop_promotion_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.code := UPPER(BTRIM(COALESCE(NEW.code, '')));
  IF NEW.code = '' THEN
    RAISE EXCEPTION 'Промокод не може бути порожнім';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.partners
    WHERE UPPER(BTRIM(promo_code)) = NEW.code
  ) THEN
    RAISE EXCEPTION 'Промокод уже використовується у таблиці партнерів';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shop_promotions_code_guard ON public.shop_promotions;
CREATE TRIGGER trg_shop_promotions_code_guard
  BEFORE INSERT OR UPDATE ON public.shop_promotions
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_guard_shop_promotion_code();

CREATE OR REPLACE FUNCTION public.normalize_and_guard_partner_promo_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.promo_code := UPPER(BTRIM(COALESCE(NEW.promo_code, '')));
  IF NEW.promo_code = '' THEN
    RAISE EXCEPTION 'Промокод партнера не може бути порожнім';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.shop_promotions
    WHERE UPPER(BTRIM(code)) = NEW.promo_code
  ) THEN
    RAISE EXCEPTION 'Промокод уже використовується в акціях вітрини';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_partners_promo_code_guard ON public.partners;
CREATE TRIGGER trg_partners_promo_code_guard
  BEFORE INSERT OR UPDATE ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_guard_partner_promo_code();

DROP TRIGGER IF EXISTS set_updated_at_shop_promotions ON public.shop_promotions;
CREATE TRIGGER set_updated_at_shop_promotions
  BEFORE UPDATE ON public.shop_promotions
  FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

-- ============================================================
-- 5. SHOP BUNDLES
-- ============================================================
CREATE TABLE IF NOT EXISTS public.shop_bundles (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                 text NOT NULL,
  trigger_item_type     text NOT NULL DEFAULT 'device' CHECK (trigger_item_type IN ('device')),
  trigger_device_type   text CHECK (trigger_device_type IS NULL OR trigger_device_type IN ('phone', 'tablet', 'laptop', 'watch', 'other')),
  target_accessory_type text NOT NULL CHECK (target_accessory_type IN ('case', 'screen_protector', 'charger', 'powerbank', 'cable', 'headphones', 'speaker', 'other')),
  discount_type         text NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value        integer NOT NULL CHECK (discount_value > 0),
  priority              integer NOT NULL DEFAULT 100,
  is_active             boolean NOT NULL DEFAULT true,
  starts_at             timestamptz,
  ends_at               timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_bundles_percent_cap CHECK (discount_type <> 'percent' OR discount_value <= 100),
  CONSTRAINT shop_bundles_dates_valid CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_shop_bundles_active
  ON public.shop_bundles (priority ASC, created_at DESC)
  WHERE is_active = true;

DROP TRIGGER IF EXISTS set_updated_at_shop_bundles ON public.shop_bundles;
CREATE TRIGGER set_updated_at_shop_bundles
  BEFORE UPDATE ON public.shop_bundles
  FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

-- ============================================================
-- 6. TRADE-IN REQUESTS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.trade_in_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name       text NOT NULL,
  customer_phone      text NOT NULL,
  phone_key           text NOT NULL,
  device_model        text NOT NULL,
  storage             text,
  condition_note      text,
  battery_health      integer CHECK (battery_health IS NULL OR (battery_health >= 1 AND battery_health <= 100)),
  desired_device_id   uuid REFERENCES public.devices(id) ON DELETE SET NULL,
  preferred_messenger text CHECK (preferred_messenger IS NULL OR preferred_messenger IN ('telegram', 'viber', 'whatsapp', 'call')),
  messenger_contact   text,
  status              text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'completed', 'rejected')),
  estimated_price     integer CHECK (estimated_price IS NULL OR estimated_price >= 0),
  manager_note        text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_status_created
  ON public.trade_in_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_phone_key
  ON public.trade_in_requests (phone_key);

DROP TRIGGER IF EXISTS set_updated_at_trade_in_requests ON public.trade_in_requests;
CREATE TRIGGER set_updated_at_trade_in_requests
  BEFORE UPDATE ON public.trade_in_requests
  FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

-- ============================================================
-- 7. PUBLIC RATE LIMITS & ATOMIC CHECK FUNCTION
-- ============================================================
CREATE TABLE IF NOT EXISTS public.public_rate_limits (
  rate_key          text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  hit_count         integer NOT NULL DEFAULT 1 CHECK (hit_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_public_rate_limits_window_started
  ON public.public_rate_limits (window_started_at);

ALTER TABLE public.public_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_public_rate_limit(
  p_key            text,
  p_window_seconds integer,
  p_max_hits       integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_key  text;
  v_hits integer;
BEGIN
  v_key := NULLIF(BTRIM(COALESCE(p_key, '')), '');
  IF v_key IS NULL THEN
    RAISE EXCEPTION 'Ключ ліміту запитів не може бути порожнім';
  END IF;
  IF p_window_seconds IS NULL OR p_window_seconds <= 0 THEN
    RAISE EXCEPTION 'Вікно ліміту запитів має бути більшим за 0';
  END IF;
  IF p_max_hits IS NULL OR p_max_hits <= 0 THEN
    RAISE EXCEPTION 'Ліміт запитів має бути більшим за 0';
  END IF;

  INSERT INTO public.public_rate_limits (rate_key, window_started_at, hit_count)
  VALUES (v_key, now(), 1)
  ON CONFLICT (rate_key) DO UPDATE
    SET window_started_at = CASE
          WHEN public.public_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          THEN now()
          ELSE public.public_rate_limits.window_started_at
        END,
        hit_count = CASE
          WHEN public.public_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          THEN 1
          ELSE public.public_rate_limits.hit_count + 1
        END
  RETURNING hit_count INTO v_hits;

  IF random() < 0.02 THEN
    DELETE FROM public.public_rate_limits
    WHERE window_started_at < now() - interval '1 day';
  END IF;

  RETURN v_hits <= p_max_hits;
END;
$$;

REVOKE ALL ON FUNCTION public.check_public_rate_limit(text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_public_rate_limit(text, integer, integer) FROM anon;
REVOKE ALL ON FUNCTION public.check_public_rate_limit(text, integer, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.check_public_rate_limit(text, integer, integer) TO service_role;

-- ============================================================
-- 8. ROW LEVEL SECURITY (OWNER / MANAGER ONLY, ZERO ANON ACCESS)
-- ============================================================
ALTER TABLE public.shop_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shop_banners_select_admins ON public.shop_banners;
CREATE POLICY shop_banners_select_admins
  ON public.shop_banners FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_banners_insert_admins ON public.shop_banners;
CREATE POLICY shop_banners_insert_admins
  ON public.shop_banners FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_banners_update_admins ON public.shop_banners;
CREATE POLICY shop_banners_update_admins
  ON public.shop_banners FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_banners_delete_admins ON public.shop_banners;
CREATE POLICY shop_banners_delete_admins
  ON public.shop_banners FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );

ALTER TABLE public.shop_promotions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shop_promotions_select_admins ON public.shop_promotions;
CREATE POLICY shop_promotions_select_admins
  ON public.shop_promotions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_promotions_insert_admins ON public.shop_promotions;
CREATE POLICY shop_promotions_insert_admins
  ON public.shop_promotions FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_promotions_update_admins ON public.shop_promotions;
CREATE POLICY shop_promotions_update_admins
  ON public.shop_promotions FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_promotions_delete_admins ON public.shop_promotions;
CREATE POLICY shop_promotions_delete_admins
  ON public.shop_promotions FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );

ALTER TABLE public.shop_bundles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shop_bundles_select_admins ON public.shop_bundles;
CREATE POLICY shop_bundles_select_admins
  ON public.shop_bundles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_bundles_insert_admins ON public.shop_bundles;
CREATE POLICY shop_bundles_insert_admins
  ON public.shop_bundles FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_bundles_update_admins ON public.shop_bundles;
CREATE POLICY shop_bundles_update_admins
  ON public.shop_bundles FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS shop_bundles_delete_admins ON public.shop_bundles;
CREATE POLICY shop_bundles_delete_admins
  ON public.shop_bundles FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );

ALTER TABLE public.trade_in_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trade_in_requests_select_admins ON public.trade_in_requests;
CREATE POLICY trade_in_requests_select_admins
  ON public.trade_in_requests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS trade_in_requests_insert_admins ON public.trade_in_requests;
CREATE POLICY trade_in_requests_insert_admins
  ON public.trade_in_requests FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS trade_in_requests_update_admins ON public.trade_in_requests;
CREATE POLICY trade_in_requests_update_admins
  ON public.trade_in_requests FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
DROP POLICY IF EXISTS trade_in_requests_delete_admins ON public.trade_in_requests;
CREATE POLICY trade_in_requests_delete_admins
  ON public.trade_in_requests FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('owner', 'manager')
    )
  );
