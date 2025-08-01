-- Update the function to make two calls to generate daily digest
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

  -- First call: Regular digest (existing behavior)
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', format('Bearer %s', v_cron_secret)
    )
  );

  -- Second call: Raw details digest
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', format('Bearer %s', v_cron_secret)
    ),
    body := jsonb_build_object(
      'rawDetails', true
    )
  );
END;
$$ LANGUAGE plpgsql; 