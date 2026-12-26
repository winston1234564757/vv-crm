-- Додає необов'язкові фотографії пристрою до заявок Trade-In.
ALTER TABLE public.trade_in_requests
  ADD COLUMN IF NOT EXISTS photo_urls text[] NOT NULL DEFAULT '{}';
