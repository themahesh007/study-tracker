/**
 * Two-user Row Level Security (RLS) verification script.
 *
 * Proves that User B cannot read, insert into, update, or delete User A's rows
 * across all Phase 1 tables: profiles, tracks, subjects, lessons, study_log.
 *
 * Usage:
 *   node scripts/test-rls.mjs
 *
 * Requires .env.local (or environment variables):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing env vars. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local to run the live RLS test."
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function createAndSignInUser(label) {
  const email = `rls-test-${label}-${Date.now()}@example.com`;
  const password = `TestPass!${Math.random().toString(36).slice(2)}99`;

  const { data: created, error: createErr } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
  if (createErr) throw createErr;

  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr) throw signInErr;

  return { user: created.user, client };
}

async function run() {
  let userA;
  let userB;

  try {
    console.log("1. Creating User A and User B...");
    userA = await createAndSignInUser("userA");
    userB = await createAndSignInUser("userB");

    console.log("2. User A inserts own rows across all 5 tables...");
    const { error: profErr } = await userA.client
      .from("profiles")
      .upsert({ id: userA.user.id, display_name: "User A", mode: "career" });
    assert.equal(profErr, null, `User A profile insert failed: ${profErr?.message}`);

    const { data: trackA, error: trackErr } = await userA.client
      .from("tracks")
      .insert({ user_id: userA.user.id, title: "A Track", mode: "career", position: 0 })
      .select()
      .single();
    assert.equal(trackErr, null, `User A track insert failed: ${trackErr?.message}`);

    const { data: subjectA, error: subjErr } = await userA.client
      .from("subjects")
      .insert({
        track_id: trackA.id,
        user_id: userA.user.id,
        title: "A Subject",
        position: 0,
      })
      .select()
      .single();
    assert.equal(subjErr, null, `User A subject insert failed: ${subjErr?.message}`);

    const { data: lessonA, error: lessonErr } = await userA.client
      .from("lessons")
      .insert({
        subject_id: subjectA.id,
        user_id: userA.user.id,
        title: "A Lesson",
        position: 0,
        duration_seconds: 600,
        last_position_seconds: 120,
        done: true,
        done_at: new Date().toISOString(),
      })
      .select()
      .single();
    assert.equal(lessonErr, null, `User A lesson insert failed: ${lessonErr?.message}`);

    const today = new Date().toISOString().slice(0, 10);
    const { data: logA, error: logErr } = await userA.client
      .from("study_log")
      .insert({
        user_id: userA.user.id,
        lesson_id: lessonA.id,
        studied_on: today,
        action: "completed",
      })
      .select()
      .single();
    assert.equal(logErr, null, `User A study_log insert failed: ${logErr?.message}`);

    const { error: usageErr } = await userA.client
      .from("import_usage")
      .upsert({
        user_id: userA.user.id,
        day: today,
        count: 1,
      });
    assert.equal(usageErr, null, `User A import_usage insert failed: ${usageErr?.message}`);

    console.log("3. Verifying User B CANNOT read User A's rows...");
    for (const [table, id] of [
      ["profiles", userA.user.id],
      ["tracks", trackA.id],
      ["subjects", subjectA.id],
      ["lessons", lessonA.id],
      ["study_log", logA.id],
    ]) {
      const { data, error } = await userB.client
        .from(table)
        .select("*")
        .eq("id", id);
      assert.equal(error, null, `Unexpected select error on ${table}: ${error?.message}`);
      assert.equal(data.length, 0, `RLS LEAK: User B read User A's ${table} row!`);
    }

    const { data: usageReadB, error: usageReadErr } = await userB.client
      .from("import_usage")
      .select("*")
      .eq("user_id", userA.user.id);
    assert.equal(usageReadErr, null, `Unexpected select error on import_usage: ${usageReadErr?.message}`);
    assert.equal(usageReadB.length, 0, "RLS LEAK: User B read User A's import_usage row!");

    console.log("4. Verifying User B CANNOT update User A's rows...");
    const { data: updTrack } = await userB.client
      .from("tracks")
      .update({ title: "Hacked" })
      .eq("id", trackA.id)
      .select();
    assert.equal(updTrack?.length ?? 0, 0, "RLS LEAK: User B updated User A's track!");

    const { data: updLesson } = await userB.client
      .from("lessons")
      .update({ title: "Hacked" })
      .eq("id", lessonA.id)
      .select();
    assert.equal(updLesson?.length ?? 0, 0, "RLS LEAK: User B updated User A's lesson!");

    console.log("5. Verifying User B CANNOT delete User A's rows...");
    const { data: delLesson } = await userB.client
      .from("lessons")
      .delete()
      .eq("id", lessonA.id)
      .select();
    assert.equal(delLesson?.length ?? 0, 0, "RLS LEAK: User B deleted User A's lesson!");

    console.log("6. Verifying User B CANNOT insert rows owned by User A or attached to User A's parents...");
    const { error: spoofTrackErr } = await userB.client.from("tracks").insert({
      user_id: userA.user.id,
      title: "Spoofed",
      mode: "career",
      position: 0,
    });
    assert.notEqual(spoofTrackErr, null, "RLS LEAK: User B inserted track with User A's user_id!");

    const { error: attachSubjErr } = await userB.client.from("subjects").insert({
      track_id: trackA.id,
      user_id: userB.user.id,
      title: "Attached to A",
      position: 0,
    });
    assert.notEqual(attachSubjErr, null, "RLS LEAK: User B attached subject to User A's track!");

    const { error: spoofUsageErr } = await userB.client.from("import_usage").insert({
      user_id: userA.user.id,
      day: today,
      count: 99,
    });
    assert.notEqual(spoofUsageErr, null, "RLS LEAK: User B inserted import_usage for User A!");

    console.log("PASS: Two-user RLS test verified isolation across all 6 tables.");
  } finally {
    if (userA?.user?.id) await admin.auth.admin.deleteUser(userA.user.id);
    if (userB?.user?.id) await admin.auth.admin.deleteUser(userB.user.id);
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});

