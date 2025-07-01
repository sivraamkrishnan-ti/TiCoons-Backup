-- Define the function to be called by the cron job
CREATE OR REPLACE FUNCTION invoke_generate_daily_digest()
RETURNS void AS $$
DECLARE
  v_url text;
  v_cron_secret text;
BEGIN
  -- Use direct URL to the API endpoint
  v_url := 'https://ticoons.ti.trilogy.com/api/generate-daily-digest';
  
  -- Get cron secret from settings
  v_cron_secret := current_setting('app.settings.cron_secret');

  -- Perform the HTTP POST request to the Next.js API route
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', format('Bearer %s', v_cron_secret)
    )
  );
END;
$$ LANGUAGE plpgsql;

-- Schedule the job to run daily at 9:00 AM UTC
SELECT cron.schedule(
  'generate-daily-digest',
  '0 9 * * *',
  'SELECT invoke_generate_daily_digest()'
); 