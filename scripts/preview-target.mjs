const productionProject = "vsgkpmbbfcgdxdxmbtna";

export function requirePreviewTarget(url, env = process.env) {
  const previewRef = env.BOOKEDIN_PREVIEW_PROJECT_REF?.trim();
  let target;
  try { target = new URL(url); } catch { throw new Error("Configure a valid Supabase Preview URL."); }
  if (env.BOOKEDIN_ALLOW_PREVIEW_SEED !== "true" || !/^[a-z0-9]{20}$/.test(previewRef ?? "")
    || previewRef === productionProject || target.origin !== `https://${previewRef}.supabase.co`
    || target.pathname !== "/" || target.search || target.hash || target.username || target.password) {
    throw new Error("Preview seeding requires explicit opt-in and the configured non-production project reference.");
  }
}
