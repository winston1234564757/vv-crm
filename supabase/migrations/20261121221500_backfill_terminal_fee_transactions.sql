-- Бекфіл для транзакцій з комісією терміналу 1.3%, створених до появи колонок gross_amount / fee_amount / cashless_channel

UPDATE public.transactions
SET
  cashless_channel = 'terminal',
  fee_amount = (regexp_match(description, '-1\.3%\s+термінал:\s*-(\d+)\s*₴'))[1]::integer,
  gross_amount = amount + (regexp_match(description, '-1\.3%\s+термінал:\s*-(\d+)\s*₴'))[1]::integer
WHERE description ~ '-1\.3%\s+термінал:\s*-\d+\s*₴'
  AND (fee_amount = 0 OR cashless_channel IS NULL);
