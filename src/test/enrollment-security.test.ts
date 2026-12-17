// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const admin = "00000000-0000-4000-8000-000000000001";
const seller = "00000000-0000-4000-8000-000000000002";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role',true) $$;
    CREATE TYPE public.app_role AS ENUM ('admin','vendedor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES('${admin}','admin'),('${seller}','vendedor');
    CREATE TABLE public.matriculas(id serial, status text DEFAULT 'nao_pago');`);
  const migration = readFileSync("drizzle/migrations/0001_secure_enrollment_notifications_and_selected_access.sql", "utf8");
  for (const name of ["has_role", "protect_initial_enrollment_status"]) {
    const definition = migration.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$\\$;`));
    if (!definition) throw new Error(`Missing function ${name}`);
    await db.exec(definition[0]);
  }
  await db.exec("CREATE TRIGGER protect_initial_enrollment_status BEFORE INSERT ON public.matriculas FOR EACH ROW EXECUTE FUNCTION public.protect_initial_enrollment_status()");
});
afterAll(async () => { await db?.close(); });

async function caller(uid: string, role: string) {
  await db.query("SELECT set_config('test.uid',$1,false),set_config('test.role',$2,false)", [uid, role]);
}

describe("initial enrollment status and role privacy", () => {
  it("forces anonymous enrollment submissions to unpaid", async () => {
    await caller("", "anon");
    const { rows } = await db.query("INSERT INTO public.matriculas(status) VALUES('pago') RETURNING status");
    expect(rows).toEqual([{ status: "nao_pago" }]);
  });
  it("forces seller submissions to unpaid", async () => {
    await caller(seller, "authenticated");
    const { rows } = await db.query("INSERT INTO public.matriculas(status) VALUES('pago') RETURNING status");
    expect(rows).toEqual([{ status: "nao_pago" }]);
  });
  it("allows administrators to record payment", async () => {
    await caller(admin, "authenticated");
    const { rows } = await db.query("INSERT INTO public.matriculas(status) VALUES('pago') RETURNING status");
    expect(rows).toEqual([{ status: "pago" }]);
  });
  it("does not change previously paid enrollments", async () => {
    await caller(seller, "authenticated");
    const { rows } = await db.query("SELECT count(*)::int AS paid FROM public.matriculas WHERE status='pago'");
    expect(rows).toEqual([{ paid: 1 }]);
  });
  it("does not disclose another user's role", async () => {
    await caller(seller, "authenticated");
    const { rows } = await db.query("SELECT public.has_role($1,'admin') AS allowed", [admin]);
    expect(rows).toEqual([{ allowed: false }]);
  });
  it("preserves checks of the caller's own role", async () => {
    await caller(admin, "authenticated");
    const { rows } = await db.query("SELECT public.has_role($1,'admin') AS allowed", [admin]);
    expect(rows).toEqual([{ allowed: true }]);
  });
});