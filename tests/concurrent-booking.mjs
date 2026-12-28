import assert from "node:assert/strict";
import { spawn } from "node:child_process";

// Run only against the disposable local Postgres cluster on port 55432.
const connection = ["-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"];
const start = "((now() at time zone 'Asia/Jakarta')::date + interval '3 days 11 hours') at time zone 'Asia/Jakarta'";
const sql = `begin; set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111'; select public.create_booking('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc',${start},'Concurrent Test'); select pg_sleep(2); commit;`;

function run(sqlText) {
  return new Promise(resolve => {
    const child = spawn("psql", [...connection, "-c", sqlText], { windowsHide: true });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { output += chunk; });
    child.on("close", code => resolve({ code, output }));
  });
}

const results = await Promise.all([run(sql), run(sql)]);
assert.equal(results.filter(item => item.code === 0).length, 1, JSON.stringify(results));
assert.equal(results.filter(item => item.output.includes("bookings_no_overlap")).length, 1, JSON.stringify(results));
console.log("Concurrent requests: one committed, one rejected by bookings_no_overlap.");

const quotaCustomer = "44444444-4444-4444-8444-444444444444";
const firstBusiness = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const firstService = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const secondBusiness = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secondService = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const quotaSetup = await run(`
  insert into auth.users(id, email) values ('${quotaCustomer}', 'quota@example.com');
  update public.businesses set status = 'published' where id = '${secondBusiness}';
  insert into public.services(id, business_id, name, duration_minutes, price_idr)
  values ('${secondService}', '${secondBusiness}', 'Quota fixture', 60, 100000);
  insert into public.weekly_hours(business_id, day_of_week, opens_at, closes_at)
  select '${secondBusiness}', day, '09:00', '18:00' from generate_series(0, 6) day;
  set role authenticated;
  set request.jwt.claim.sub = '${quotaCustomer}';
  select public.create_booking('${firstBusiness}', '${firstService}', ${start} + interval '9 days', 'Quota Test');
  select public.create_booking('${firstBusiness}', '${firstService}', ${start} + interval '9 days 1 hour', 'Quota Test');
`);
assert.equal(quotaSetup.code, 0, quotaSetup.output);

const quotaResults = await Promise.all([
  [firstBusiness, firstService],
  [secondBusiness, secondService],
].map(([business, service]) => run(`
  begin;
  set role authenticated;
  set request.jwt.claim.sub = '${quotaCustomer}';
  select public.create_booking('${business}', '${service}', ${start} + interval '10 days', 'Quota Test');
  select pg_sleep(2);
  commit;
`)));
assert.equal(quotaResults.filter(item => item.code === 0).length, 1, JSON.stringify(quotaResults));
assert.equal(quotaResults.filter(item => item.output.includes("Pending booking limit reached")).length, 1,
  JSON.stringify(quotaResults));
console.log("Concurrent requests across shops: one committed, one rejected by the pending limit.");

const transitionResults = await Promise.all(["accept", "decline"].map(action => run(`
  begin;
  set role authenticated;
  set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
  select public.transition_booking(
    (select id from public.bookings where business_id = '${firstBusiness}'
      and customer_id = '${quotaCustomer}' and starts_at = ${start} + interval '9 days'),
    '${action}'
  );
  select pg_sleep(2);
  commit;
`)));
assert.equal(transitionResults.filter(result => result.code === 0).length, 1, JSON.stringify(transitionResults));
assert.equal(transitionResults.filter(result => result.output.includes("Booking transition unavailable")).length, 1,
  JSON.stringify(transitionResults));
console.log("Concurrent booking transitions: one committed, one rejected.");
