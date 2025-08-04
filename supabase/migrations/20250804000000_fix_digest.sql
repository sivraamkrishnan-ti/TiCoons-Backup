-- Fix the daily digest function to remove dependency on cron secret
-- This removes the authorization header since the API doesn't require authentication

CREATE OR REPLACE FUNCTION invoke_generate_daily_digest()
RETURNS void AS $$
DECLARE
  v_url text;
BEGIN
  -- Use direct URL to the API endpoint
  v_url := 'https://ticoons.ti.trilogy.com/api/generate-daily-digest';
  
  -- Perform the HTTP POST request to the Next.js API route
  -- Removed Authorization header since API doesn't require authentication
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json'
    )
  );

  -- Second call: Raw details digest
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
        'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
        'rawDetails', true
    )
  );
END;
$$ LANGUAGE plpgsql;