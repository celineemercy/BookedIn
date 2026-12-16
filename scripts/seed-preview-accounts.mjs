#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key] && val) process.env[key] = val;
  }
}

const rootDir = process.cwd();
loadEnvFile(path.join(rootDir, ".env.local"));
loadEnvFile(path.join(rootDir, ".env"));

// These scripts mutate users and demo data. Require an explicit disposable-project opt-in.
if (process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Set ALLOW_DEMO_SEED=true only for a disposable development Supabase project.");
  process.exit(1);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  console.error("Set them in .env.local (ignored by Git) or environment variables, then re-run:");
  console.error("  npm run seed:preview");
  process.exit(1);
}

const accounts = [
  {
    key: "buyer",
    email: (process.env.PREVIEW_BUYER_EMAIL || "preview-buyer@bookedin.test").trim().toLowerCase(),
    displayName: "Preview Buyer",
    role: "buyer",
    isAdmin: false,
  },
  {
    key: "seller",
    email: (process.env.PREVIEW_SELLER_EMAIL || "preview-seller@bookedin.test").trim().toLowerCase(),
    displayName: "Preview Seller",
    role: "seller",
    isAdmin: false,
  },
  {
    key: "admin",
    email: (process.env.PREVIEW_ADMIN_EMAIL || "preview-admin@bookedin.test").trim().toLowerCase(),
    displayName: "Preview Admin",
    role: "admin",
    isAdmin: true,
  },
];

function generateTemporaryPassword() {
  return `Bk!${crypto.randomBytes(15).toString("base64url")}9a`;
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(email) {
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => (u.email || "").toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function upsertAccount(spec) {
  const password = generateTemporaryPassword();
  const existing = await findUserByEmail(spec.email);
  let userId;

  if (existing) {
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: { display_name: spec.displayName },
    });
    if (error) throw error;
    userId = data.user.id;
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: spec.email,
      password,
      email_confirm: true,
      user_metadata: { display_name: spec.displayName },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const { error: profileError } = await admin
    .from("profiles")
    .upsert(
      {
        id: userId,
        display_name: spec.displayName,
        role: spec.role,
        is_admin: spec.isAdmin,
      },
      { onConflict: "id" }
    );
  if (profileError) throw profileError;

  if (spec.role === "buyer") {
    const { error: demoBuyerError } = await admin
      .from("demo_buyer_emails")
      .upsert({ email: spec.email }, { onConflict: "email" });
    if (demoBuyerError) throw demoBuyerError;
  }

  return {
    id: userId,
    email: spec.email,
    password,
    role: spec.role,
    action: existing ? "updated" : "created",
  };
}

async function main() {
  const results = {};
  for (const spec of accounts) {
    results[spec.key] = await upsertAccount(spec);
  }

  const outputPath = path.join(rootDir, ".preview-credentials.local.json");
  const payload = {
    generatedAt: new Date().toISOString(),
    supabaseUrl,
    warning: "Temporary Preview credentials only. Never commit this file to Git.",
    accounts: results,
  };

  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2) + "\n", { mode: 0o600 });
  console.log("Preview accounts seeded successfully:");
  for (const [key, info] of Object.entries(results)) {
    console.log(`  - ${key}: ${info.email} (role=${info.role}, ${info.action})`);
  }
  console.log(`Temporary credentials written to ${outputPath} (gitignored).`);
}

main().catch((err) => {
  console.error("Failed to seed Preview accounts:", err instanceof Error ? err.message : err);
  process.exit(1);
});
