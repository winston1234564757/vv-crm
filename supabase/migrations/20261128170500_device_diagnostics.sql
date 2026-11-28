-- Device Diagnostics reports submitted from the VV CRM Android Diagnostics APK
CREATE TABLE IF NOT EXISTS public.device_diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_id UUID NULL REFERENCES public.repairs(id) ON DELETE SET NULL,
  device_id UUID NULL REFERENCES public.devices(id) ON DELETE SET NULL,
  imei TEXT NULL,
  serial_number TEXT NULL,
  device_brand TEXT NOT NULL,
  device_model TEXT NOT NULL,
  android_version TEXT NOT NULL,
  sdk_int INTEGER NOT NULL,
  battery_level INTEGER NULL,
  battery_health TEXT NULL,
  battery_temp_c NUMERIC(5,2) NULL,
  storage_total_gb NUMERIC(8,2) NULL,
  storage_free_gb NUMERIC(8,2) NULL,
  ram_total_gb NUMERIC(6,2) NULL,
  is_rooted BOOLEAN NOT NULL DEFAULT FALSE,
  bootloader_status TEXT NULL,
  usb_debugging_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  passed_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  overall_status TEXT NOT NULL DEFAULT 'partial' CHECK (overall_status IN ('passed', 'failed', 'partial')),
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  system_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  tester_name TEXT NULL,
  notes TEXT NULL,
  app_version TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Performance indexes for CRM lookups
CREATE INDEX IF NOT EXISTS idx_device_diagnostics_repair_id
  ON public.device_diagnostics(repair_id)
  WHERE repair_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_device_diagnostics_device_id
  ON public.device_diagnostics(device_id)
  WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_device_diagnostics_imei
  ON public.device_diagnostics(imei)
  WHERE imei IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_device_diagnostics_created_at
  ON public.device_diagnostics(created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.device_diagnostics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read device diagnostics"
  ON public.device_diagnostics
  FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert device diagnostics"
  ON public.device_diagnostics
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update device diagnostics"
  ON public.device_diagnostics
  FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete device diagnostics"
  ON public.device_diagnostics
  FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);
