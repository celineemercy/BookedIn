# Security

## Reporting a vulnerability

Do not post exploitable details, credentials, or personal data in public issues. Use the repository's GitHub Security tab to report a vulnerability privately if private reporting is enabled. If unavailable, ask the maintainer for a private reporting channel without disclosing the vulnerability publicly.

Include affected code, reproduction steps using synthetic data, impact, and any proposed fix. There is currently no guaranteed response time or maintained-version support policy.

## Credentials

Each contributor supplies credentials for their own Supabase development project. A publishable key is designed for client use; a service-role key bypasses database RLS and must remain server-side. Resend keys, cron secrets, account passwords, and database connection strings must stay private.

Filled `.env` files and generated preview credentials are ignored by Git. Docker also excludes these files. Ignore rules do not remove files already committed or erase Git history. If a secret was published, revoke or rotate it with its provider, then coordinate history cleanup where needed. Deleting the latest copy alone is insufficient.

Production and development must use separate projects and identities. Review server authorization, RLS, storage permissions, launch gates, and email access when deploying. Demo seed scripts require explicit opt-in and must target disposable data.
