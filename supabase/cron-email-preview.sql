-- Run only in the Preview database after configuring the controlled inbox
-- and storing the matching endpoint and cron secret in Preview Vault.
select cron.schedule('bookedin-email-outbox', '*/5 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'bookedin_app_url') || '/api/internal/email',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bookedin_cron_secret')),
    body := '{}'::jsonb
  );
$job$);
