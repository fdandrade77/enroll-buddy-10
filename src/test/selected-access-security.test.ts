// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const seller = "00000000-0000-4000-8000-000000000002";
const admin = "00000000-0000-4000-8000-000000000001";
const course = "00000000-0000-4000-8000-000000000003";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role',true) $$;
    CREATE TYPE public.app_role AS ENUM ('admin','vendedor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES('${admin}','admin'),('${seller}','vendedor');
    CREATE TABLE public.profiles(user_id uuid, ativo boolean);
    INSERT INTO public.profiles VALUES('${seller}',true);
    CREATE TABLE public.vendedores(id uuid, user_id uuid);
    INSERT INTO public.vendedores VALUES('${seller}','${seller}');
    CREATE TABLE public.cursos(id uuid, valor_total numeric, ativo boolean);
    INSERT INTO public.cursos VALUES('${course}',1200,true);
    CREATE TABLE public.matriculas(id serial, curso_id uuid, vendedor_id uuid, valor_total numeric);
    CREATE TABLE public.comissoes_parcelas(vendedor_id uuid);
    INSERT INTO public.comissoes_parcelas VALUES('${seller}');
    CREATE TABLE public.curso_materiais(curso_id uuid);
    INSERT INTO public.curso_materiais VALUES('${course}');
    CREATE TABLE storage.objects(bucket_id text, name text);
    INSERT INTO storage.objects VALUES('curso-materiais','${course}/file.pdf');
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
    ALTER TABLE public.matriculas ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.comissoes_parcelas ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.curso_materiais ENABLE ROW LEVEL SECURITY;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Vendedores can view own matriculas" ON public.matriculas FOR SELECT TO authenticated USING(true);
    CREATE POLICY "Vendedores view own comissoes" ON public.comissoes_parcelas FOR SELECT TO authenticated USING(true);
    CREATE POLICY "Vendedores view materiais of active cursos" ON public.curso_materiais FOR SELECT TO authenticated USING(true);
    CREATE POLICY "Authorized users read curso materials" ON storage.objects FOR SELECT TO authenticated USING(true);
    GRANT USAGE ON SCHEMA public,auth,storage TO authenticated;
    GRANT SELECT ON ALL TABLES IN SCHEMA public,storage TO authenticated;`);
  const previous = readFileSync("drizzle/migrations/0001_secure_enrollment_notifications_and_selected_access.sql","utf8");
  await db.exec(previous.match(/CREATE OR REPLACE FUNCTION public\.has_role\([\s\S]*?\$\$;/)![0]);
  await db.exec(readFileSync("drizzle/migrations/0002_protect_enrollment_price_and_active_seller_access.sql","utf8"));
});
afterAll(async () => { await db?.close(); });
async function caller(uid: string, role: string) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('test.uid',$1,false),set_config('test.role',$2,false)",[uid,role]);
}
async function insertPrice(value: number) {
  return (await db.query<{valor_total: string}>("INSERT INTO public.matriculas(curso_id,vendedor_id,valor_total) VALUES($1,$2,$3) RETURNING valor_total",[course,seller,value])).rows[0].valor_total;
}
describe("public enrollment price integrity", () => {
  it("replaces an inflated anonymous price with the saved course price", async () => {
    await caller("","anon"); expect(Number(await insertPrice(1000000))).toBe(1200);
  });
  it("also derives the price for signed-in sellers", async () => {
    await caller(seller,"authenticated"); expect(Number(await insertPrice(9999))).toBe(1200);
  });
  it("preserves administrator discounts", async () => {
    await caller(admin,"authenticated"); expect(Number(await insertPrice(1080))).toBe(1080);
  });
  it("keeps existing price snapshots after course prices change", async () => {
    await caller("","anon"); await db.exec("UPDATE public.cursos SET valor_total=1500");
    const {rows}=await db.query("SELECT valor_total::int AS price FROM public.matriculas ORDER BY id");
    expect(rows).toEqual([{price:1200},{price:1200},{price:1080}]);
  });
  it("rejects new public enrollments for unavailable courses", async () => {
    await caller("","anon"); await db.exec("UPDATE public.cursos SET ativo=false");
    await expect(insertPrice(1000000)).rejects.toThrow("Curso indisponível");
    await db.exec("UPDATE public.cursos SET ativo=true");
  });
});
describe("seller access revocation", () => {
  async function counts() {
    await db.exec("SET ROLE authenticated");
    const result=await db.query("SELECT (SELECT count(*)::int FROM public.matriculas) AS students,(SELECT count(*)::int FROM public.comissoes_parcelas) AS commissions,(SELECT count(*)::int FROM public.curso_materiais) AS materials,(SELECT count(*)::int FROM storage.objects) AS files");
    await db.exec("RESET ROLE"); return result.rows[0];
  }
  it("retains active seller access to their students and materials", async () => {
    await caller(seller,"authenticated");
    expect(await counts()).toEqual({students:3,commissions:1,materials:1,files:1});
  });
  it("denies all selected data immediately after profile deactivation", async () => {
    await caller(seller,"authenticated"); await db.exec("UPDATE public.profiles SET ativo=false");
    expect(await counts()).toEqual({students:0,commissions:0,materials:0,files:0});
  });
  it("also denies access after role removal, even with an active profile", async () => {
    await caller(seller,"authenticated"); await db.exec(`UPDATE public.profiles SET ativo=true; DELETE FROM public.user_roles WHERE user_id='${seller}'`);
    expect(await counts()).toEqual({students:0,commissions:0,materials:0,files:0});
  });
});
