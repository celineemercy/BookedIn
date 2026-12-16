import test from "node:test";
import assert from "node:assert/strict";

// Mirror pure role logic from lib/roles.ts for fast node --test verification
function normalizeRole(role, isAdmin) {
  if (role === "admin" || isAdmin === true) return "admin";
  if (role === "seller") return "seller";
  return "buyer";
}

function canAccessSeller(role) {
  return role === "seller" || role === "admin";
}

function canAccessAdmin(role) {
  return role === "admin";
}

function defaultHomeForRole(role) {
  if (role === "admin") return "/admin";
  if (role === "seller") return "/seller/dashboard";
  return "/account";
}

test("normalizeRole defaults unknown or empty roles to buyer", () => {
  assert.equal(normalizeRole(undefined, false), "buyer");
  assert.equal(normalizeRole(null, null), "buyer");
  assert.equal(normalizeRole("superadmin", false), "buyer");
  assert.equal(normalizeRole("buyer", false), "buyer");
});

test("normalizeRole recognizes seller and admin accurately", () => {
  assert.equal(normalizeRole("seller", false), "seller");
  assert.equal(normalizeRole("admin", true), "admin");
  assert.equal(normalizeRole("buyer", true), "admin");
});

test("RBAC boundaries block buyers from seller and admin access", () => {
  assert.equal(canAccessSeller("buyer"), false);
  assert.equal(canAccessAdmin("buyer"), false);
  assert.equal(defaultHomeForRole("buyer"), "/account");
});

test("RBAC boundaries allow seller only on seller flows, not admin", () => {
  assert.equal(canAccessSeller("seller"), true);
  assert.equal(canAccessAdmin("seller"), false);
  assert.equal(defaultHomeForRole("seller"), "/seller/dashboard");
});

test("RBAC boundaries allow admin on both seller and admin flows", () => {
  assert.equal(canAccessSeller("admin"), true);
  assert.equal(canAccessAdmin("admin"), true);
  assert.equal(defaultHomeForRole("admin"), "/admin");
});
