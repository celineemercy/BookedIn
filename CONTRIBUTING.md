# Contributing

Bug reports, documentation, accessibility improvements, and focused code changes are welcome.

## Getting started

Use Node.js 24, run `npm ci`, and follow [setup](docs/SETUP.md) with your own development Supabase project. Keep credentials and personal data out of issues, screenshots, fixtures, and commits.

Create a branch for one focused change. Follow the existing TypeScript and Tailwind conventions. Keep authorization in server actions and database policies; hiding a control in the UI is not an authorization check. Privileged Supabase clients belong only in server code. Preserve Asia/Jakarta scheduling behavior unless the change intentionally revises it.

For schema changes, add a new ordered migration instead of editing migrations already applied to deployed projects. Explain compatibility and rollout steps. Update `.env.example` and setup documentation when configuration changes.

## Before opening a pull request

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

Add meaningful regression coverage for behavior changes. Run the relevant browser or SQL checks when changing UI, accessibility, scheduling, roles, or database rules. Describe what changed, why, how it was verified, and any checks you could not run. Include screenshots for visible changes, using synthetic data.

Use the issue and pull request templates. For bugs, include reproduction steps, expected behavior, and your Node/browser versions. Discuss major changes in an issue first. Keep reviews respectful, specific, and focused on the work. Report security concerns privately following [SECURITY.md](SECURITY.md).

Contributions are provided under the repository's [MIT license](LICENSE).
