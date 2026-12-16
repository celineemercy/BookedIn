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
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(email) {
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => (u.email || "").toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function ensureSellerAccount(email, displayName) {
  const existing = await findUserByEmail(email);
  let userId;
  if (existing) {
    userId = existing.id;
  } else {
    const password = `Bk!${crypto.randomBytes(15).toString("base64url")}9a`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error) throw error;
    userId = data.user.id;
  }
  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: userId, display_name: displayName, role: "seller", is_admin: false }, { onConflict: "id" });
  if (profileError) throw profileError;
  return userId;
}

const DEMO_SHOPS = [
  {
    ownerEmail: (process.env.PREVIEW_SELLER_EMAIL || "preview-seller@bookedin.test").trim().toLowerCase(),
    ownerName: "Preview Seller",
    slug: "studio-rambut-senopati-demo",
    name: "Studio Rambut Senopati (Demo)",
    category: "Salon",
    area: "Jakarta Selatan",
    address: "Jl. Senopati No. 42, Kebayoran Baru, Jakarta Selatan",
    contact_phone: "+62 812-8800-1101",
    description:
      "Salon rambut modern di area Senopati dengan layanan potong, styling, creambath herbal, dan pewarnaan rambut oleh stylist berpengalaman.",
    lat: -6.2305,
    lng: 106.8095,
    cover_url: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80",
    gallery_urls: [
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80",
      "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=1000&q=80",
    ],
    services: [
      { name: "Potong & Blow Styling", duration_minutes: 45, price_idr: 165000 },
      { name: "Creambath Herbal & Pijat Bahu", duration_minutes: 60, price_idr: 195000 },
      { name: "Hair Gloss & Perawatan Kilau", duration_minutes: 90, price_idr: 340000 },
    ],
  },
  {
    ownerEmail: "demo-barber@bookedin.test",
    ownerName: "Pemilik Pangkas Menteng",
    slug: "pangkas-rapi-menteng-demo",
    name: "Pangkas Rapi Menteng (Demo)",
    category: "Barbershop",
    area: "Jakarta Pusat",
    address: "Jl. H. Agus Salim No. 18, Menteng, Jakarta Pusat",
    contact_phone: "+62 812-8800-1102",
    description:
      "Barbershop klasik dan rapi di Menteng. Menyediakan potong rambut presisi, cukur jenggot handuk hangat, dan pijat kepala ringan.",
    lat: -6.1912,
    lng: 106.8265,
    cover_url: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1200&q=80",
    gallery_urls: [
      "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1000&q=80",
      "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=1000&q=80",
    ],
    services: [
      { name: "Executive Haircut & Wash", duration_minutes: 45, price_idr: 95000 },
      { name: "Beard Trim & Hot Towel", duration_minutes: 30, price_idr: 65000 },
      { name: "Full Grooming Package", duration_minutes: 75, price_idr: 150000 },
    ],
  },
  {
    ownerEmail: "demo-nails@bookedin.test",
    ownerName: "Pemilik Kuku Cantik Kemang",
    slug: "kuku-cantik-kemang-demo",
    name: "Kuku Cantik Kemang (Demo)",
    category: "Nail Studio",
    area: "Jakarta Selatan",
    address: "Jl. Kemang Raya No. 77, Mampang Prapatan, Jakarta Selatan",
    contact_phone: "+62 812-8800-1103",
    description:
      "Studio manicure, pedicure, dan nail art minimalis dengan peralatan steril serta pilihan warna gel polish tahan lama.",
    lat: -6.2607,
    lng: 106.8133,
    cover_url: "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1200&q=80",
    gallery_urls: [
      "https://images.unsplash.com/photo-1519014816548-bf5fe059798b?auto=format&fit=crop&w=1000&q=80",
      "https://images.unsplash.com/photo-1632345031435-8727f6897d53?auto=format&fit=crop&w=1000&q=80",
    ],
    services: [
      { name: "Classic Gel Manicure", duration_minutes: 60, price_idr: 175000 },
      { name: "Spa Pedicure & Scrub", duration_minutes: 60, price_idr: 190000 },
      { name: "Simple Nail Art Add-On", duration_minutes: 30, price_idr: 85000 },
    ],
  },
  {
    ownerEmail: "demo-spa@bookedin.test",
    ownerName: "Pemilik Teduh Spa Pik",
    slug: "teduh-spa-kelapa-gading-demo",
    name: "Teduh Spa Kelapa Gading (Demo)",
    category: "Spa",
    area: "Jakarta Utara",
    address: "Jl. Boulevard Raya Blok QA3 No. 12, Kelapa Gading, Jakarta Utara",
    contact_phone: "+62 812-8800-1104",
    description:
      "Ruang relaksasi tenang untuk pijat aromaterapi, refleksi kaki, dan lulur tradisional Jawa di Jakarta Utara.",
    lat: -6.1574,
    lng: 106.9062,
    cover_url: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1200&q=80",
    gallery_urls: [
      "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1000&q=80",
      "https://images.unsplash.com/photo-1519823551278-64ac92734fb1?auto=format&fit=crop&w=1000&q=80",
    ],
    services: [
      { name: "Aromatherapy Full Body Massage", duration_minutes: 90, price_idr: 280000 },
      { name: "Refleksi Kaki & Punggung", duration_minutes: 60, price_idr: 145000 },
      { name: "Lulur Jawa & Mandi Rempah", duration_minutes: 90, price_idr: 320000 },
    ],
  },
  {
    ownerEmail: "demo-pending-seller@bookedin.test",
    ownerName: "Calon Mitra Salon Kemayoran",
    slug: "salon-harmoni-kemayoran-demo",
    name: "Salon Harmoni Kemayoran (Demo Pengajuan)",
    category: "Salon",
    area: "Jakarta Pusat",
    address: "Jl. Benyamin Sueb No. 25, Kemayoran, Jakarta Pusat",
    contact_phone: "+62 812-8800-1105",
    description:
      "Contoh pengajuan usaha baru yang menunggu peninjauan admin di /admin. Menyediakan perawatan rambut, blow dry, dan hair spa.",
    lat: -6.1562,
    lng: 106.8511,
    status: "pending_review",
    cover_url: "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80",
    gallery_urls: [
      "https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=1000&q=80",
    ],
    services: [
      { name: "Haircut & Blow Dry", duration_minutes: 45, price_idr: 120000 },
      { name: "Hair Spa Vitamin", duration_minutes: 60, price_idr: 175000 },
    ],
  },
];

async function upsertBusiness(shop) {
  const ownerId = await ensureSellerAccount(shop.ownerEmail, shop.ownerName);

  const { data: existing } = await admin
    .from("businesses")
    .select("id")
    .eq("owner_id", ownerId)
    .maybeSingle();

  let businessId;
  if (existing) {
    const { data, error } = await admin
      .from("businesses")
      .update({
        slug: shop.slug,
        name: shop.name,
        category: shop.category,
        area: shop.area,
        address: shop.address,
        contact_phone: shop.contact_phone,
        description: shop.description,
        lat: shop.lat,
        lng: shop.lng,
        cover_url: shop.cover_url,
        gallery_urls: shop.gallery_urls,
        status: shop.status || "published",
        is_demo: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select("id")
      .single();
    if (error) throw error;
    businessId = data.id;
  } else {
    const { data, error } = await admin
      .from("businesses")
      .insert({
        owner_id: ownerId,
        slug: shop.slug,
        name: shop.name,
        category: shop.category,
        area: shop.area,
        address: shop.address,
        contact_phone: shop.contact_phone,
        description: shop.description,
        lat: shop.lat,
        lng: shop.lng,
        cover_url: shop.cover_url,
        gallery_urls: shop.gallery_urls,
        status: shop.status || "published",
        is_demo: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    businessId = data.id;
  }

  // Upsert weekly hours: open Mon-Sat 09:00-20:00, Sun 10:00-18:00
  const hours = Array.from({ length: 7 }, (_, day) => ({
    business_id: businessId,
    day_of_week: day,
    opens_at: day === 0 ? "10:00" : "09:00",
    closes_at: day === 0 ? "18:00" : "20:00",
  }));
  const { error: hoursError } = await admin
    .from("weekly_hours")
    .upsert(hours, { onConflict: "business_id,day_of_week" });
  if (hoursError) throw hoursError;

  // Idempotently ensure services exist by name
  const { data: existingServices } = await admin
    .from("services")
    .select("id, name")
    .eq("business_id", businessId);
  const existingMap = new Map((existingServices || []).map((s) => [s.name, s.id]));

  let firstServiceId = null;
  for (const svc of shop.services) {
    const existingSvcId = existingMap.get(svc.name);
    if (existingSvcId) {
      const { error } = await admin
        .from("services")
        .update({ duration_minutes: svc.duration_minutes, price_idr: svc.price_idr, active: true })
        .eq("id", existingSvcId);
      if (error) throw error;
      if (!firstServiceId) firstServiceId = existingSvcId;
    } else {
      const { data, error } = await admin
        .from("services")
        .insert({ business_id: businessId, ...svc, active: true })
        .select("id")
        .single();
      if (error) throw error;
      if (!firstServiceId) firstServiceId = data.id;
    }
  }

  return { businessId, firstServiceId, name: shop.name, slug: shop.slug };
}

async function seedSamplePendingBooking(sellerBusinessId, serviceId) {
  const credsPath = path.join(rootDir, ".preview-credentials.local.json");
  if (!publishableKey || !fs.existsSync(credsPath)) {
    return { skipped: true, reason: "Missing publishable key or .preview-credentials.local.json" };
  }

  const creds = JSON.parse(fs.readFileSync(credsPath, "utf8"));
  const buyer = creds?.accounts?.buyer;
  if (!buyer?.email || !buyer?.password) {
    return { skipped: true, reason: "Buyer credentials not found in .preview-credentials.local.json" };
  }

  // Check if a pending booking already exists for this buyer & seller business
  const { data: existingBookings } = await admin
    .from("bookings")
    .select("id, status, starts_at")
    .eq("business_id", sellerBusinessId)
    .eq("customer_id", buyer.id)
    .in("status", ["pending", "accepted"])
    .limit(1);

  if (existingBookings && existingBookings.length > 0) {
    return { skipped: false, existing: true, bookingId: existingBookings[0].id, startsAt: existingBookings[0].starts_at };
  }

  // Pick tomorrow at 11:00 WIB (+07:00)
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const jakartaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(tomorrow);
  const startsAt = `${jakartaDate}T11:00:00+07:00`;

  // Read current bookings_open setting so we restore it safely
  const { data: setting } = await admin
    .from("platform_settings")
    .select("enabled")
    .eq("key", "bookings_open")
    .maybeSingle();
  const wasOpen = Boolean(setting?.enabled);

  try {
    if (!wasOpen) {
      await admin.from("platform_settings").upsert({ key: "bookings_open", enabled: true }, { onConflict: "key" });
    }

    const buyerClient = createClient(supabaseUrl, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: signInError } = await buyerClient.auth.signInWithPassword({
      email: buyer.email,
      password: buyer.password,
    });
    if (signInError) throw signInError;

    const { data: bookingId, error: bookingError } = await buyerClient.rpc("create_booking", {
      p_business_id: sellerBusinessId,
      p_service_id: serviceId,
      p_starts_at: startsAt,
      p_customer_name: "Preview Buyer",
      p_customer_phone: "+62 812-0000-9999",
    });
    if (bookingError) throw bookingError;

    return { skipped: false, existing: false, bookingId: String(bookingId), startsAt };
  } finally {
    if (!wasOpen) {
      await admin.from("platform_settings").upsert({ key: "bookings_open", enabled: false }, { onConflict: "key" });
    }
  }
}

async function seedSampleReportedReview(barberBusinessId, serviceId) {
  const credsPath = path.join(rootDir, ".preview-credentials.local.json");
  if (!publishableKey || !fs.existsSync(credsPath)) {
    return { skipped: true, reason: "Missing publishable key or .preview-credentials.local.json" };
  }
  const creds = JSON.parse(fs.readFileSync(credsPath, "utf8"));
  const buyer = creds?.accounts?.buyer;
  if (!buyer?.email || !buyer?.password) {
    return { skipped: true, reason: "Buyer credentials not found" };
  }

  // Check if a reported review already exists for this business
  const { data: existingReview } = await admin
    .from("reviews")
    .select("id")
    .eq("business_id", barberBusinessId)
    .not("reported_at", "is", null)
    .limit(1);

  if (existingReview && existingReview.length > 0) {
    return { skipped: false, existing: true, reviewId: existingReview[0].id };
  }

  // Find or create a completed booking for this buyer & business
  let bookingId;
  const { data: completedBookings } = await admin
    .from("bookings")
    .select("id")
    .eq("business_id", barberBusinessId)
    .eq("customer_id", buyer.id)
    .eq("status", "completed")
    .limit(1);

  if (completedBookings && completedBookings.length > 0) {
    bookingId = completedBookings[0].id;
  } else {
    const tomorrow = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const jakartaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(tomorrow);
    const startsAt = `${jakartaDate}T14:00:00+07:00`;

    const { data: setting } = await admin
      .from("platform_settings")
      .select("enabled")
      .eq("key", "bookings_open")
      .maybeSingle();
    const wasOpen = Boolean(setting?.enabled);

    try {
      if (!wasOpen) {
        await admin.from("platform_settings").upsert({ key: "bookings_open", enabled: true }, { onConflict: "key" });
      }
      const buyerClient = createClient(supabaseUrl, publishableKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error: signInError } = await buyerClient.auth.signInWithPassword({
        email: buyer.email,
        password: buyer.password,
      });
      if (signInError) throw signInError;

      const { data: newBookingId, error: bookingError } = await buyerClient.rpc("create_booking", {
        p_business_id: barberBusinessId,
        p_service_id: serviceId,
        p_starts_at: startsAt,
        p_customer_name: "Preview Buyer",
        p_customer_phone: "+62 812-0000-9999",
      });
      if (bookingError) throw bookingError;
      bookingId = String(newBookingId);

      // Mark booking as completed (3 days ago) so it also shows in completed revenue!
      const pastStart = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const pastEnd = new Date(pastStart.getTime() + 45 * 60 * 1000);
      const { error: updateErr } = await admin
        .from("bookings")
        .update({
          status: "completed",
          starts_at: pastStart.toISOString(),
          ends_at: pastEnd.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", bookingId);
      if (updateErr) throw updateErr;
    } finally {
      if (!wasOpen) {
        await admin.from("platform_settings").upsert({ key: "bookings_open", enabled: false }, { onConflict: "key" });
      }
    }
  }

  const { data: review, error: reviewErr } = await admin
    .from("reviews")
    .upsert(
      {
        booking_id: bookingId,
        business_id: barberBusinessId,
        customer_id: buyer.id,
        rating: 2,
        body: "Contoh ulasan yang dilaporkan: komentar tidak relevan / promosi tautan luar (data uji moderasi admin).",
        visible: true,
        reported_at: new Date().toISOString(),
        report_reason: "Spam / komentar tidak relevan dengan layanan.",
      },
      { onConflict: "booking_id" }
    )
    .select("id")
    .single();
  if (reviewErr) throw reviewErr;

  return { skipped: false, existing: false, reviewId: review.id };
}

async function main() {
  const seeded = [];
  for (const shop of DEMO_SHOPS) {
    const res = await upsertBusiness(shop);
    seeded.push(res);
  }

  console.log("Demo UMKM seeded successfully:");
  for (const item of seeded) {
    console.log(`  - ${item.name} (/business/${item.slug})`);
  }

  const bookingResult = await seedSamplePendingBooking(seeded[0].businessId, seeded[0].firstServiceId);
  if (bookingResult.skipped) {
    console.log(`Sample booking skipped: ${bookingResult.reason}`);
  } else {
    console.log(
      `Sample pending booking ${bookingResult.existing ? "already exists" : "created"}: id=${bookingResult.bookingId}, starts_at=${bookingResult.startsAt}`
    );
  }

  const reviewResult = await seedSampleReportedReview(seeded[1].businessId, seeded[1].firstServiceId);
  if (reviewResult.skipped) {
    console.log(`Sample reported review skipped: ${reviewResult.reason}`);
  } else {
    console.log(
      `Sample reported review ${reviewResult.existing ? "already exists" : "created"}: id=${reviewResult.reviewId}`
    );
  }

  // Seed 2 saved/favorite businesses for Preview Buyer
  const credsPath = path.join(rootDir, ".preview-credentials.local.json");
  if (fs.existsSync(credsPath)) {
    const creds = JSON.parse(fs.readFileSync(credsPath, "utf8"));
    const buyerId = creds?.accounts?.buyer?.id;
    if (buyerId) {
      const favIds = [seeded[0].businessId, seeded[2].businessId];
      const { error: favError } = await admin
        .from("favorites")
        .upsert(
          favIds.map((business_id) => ({ customer_id: buyerId, business_id })),
          { onConflict: "customer_id,business_id" }
        );
      if (favError) throw favError;
      console.log(`Sample favorites seeded for Preview Buyer: ${seeded[0].name}, ${seeded[2].name}`);
    }
  }
}

main().catch((err) => {
  console.error("Failed to seed demo UMKM:", err instanceof Error ? err.message : err);
  process.exit(1);
});
