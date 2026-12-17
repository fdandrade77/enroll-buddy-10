// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";

type Handler = (req: Request) => Promise<Response> | Response;
function handler(name: string, globals: Record<string, unknown> = {}): Handler {
  let callback: Handler;
  const source = readFileSync(`supabase/functions/${name}/index.ts`, "utf8").replace(/^import .*\n/gm, "");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  runInNewContext(js, { Request, Response, console: { log() {}, error() {} }, z,
    Deno: { serve: (fn: Handler) => { callback = fn; }, env: { get: () => "test-only" } },
    serve: (fn: Handler) => { callback = fn; }, ...globals });
  return callback!;
}

const id = "00000000-0000-4000-8000-000000000001";
const token = "00000000-0000-4000-8000-000000000002";
function notificationClient(job: boolean) {
  const from = vi.fn((table: string) => {
    const result = { data: table === "matricula_notification_jobs" ? (job ? { matricula_id: id } : null)
      : table === "matriculas" ? { id, nome_completo: "Aluno salvo", valor_total: 190, tipo_pagamento: "a_vista" }
      : table === "configuracoes" ? { valor: "recipient@example.test" } : null, error: null };
    const chain: any = { select: () => chain, eq: () => chain, gt: () => chain, delete: () => chain,
      maybeSingle: async () => result, single: async () => result, then: (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve) };
    return chain;
  });
  return { from };
}

describe("protected notification endpoint", () => {
  it("rejects unauthenticated calls before accessing any private data", async () => {
    const createClient = vi.fn();
    const sendTemplateEmail = vi.fn();
    const response = await handler("notify-matricula", { createClient, sendTemplateEmail })(new Request("https://app.test", { method: "POST", body: JSON.stringify({ record: { id } }) }));
    expect(response.status).toBe(401);
    expect(createClient).not.toHaveBeenCalled();
    expect(sendTemplateEmail).not.toHaveBeenCalled();
  });
  it("rejects an invented credential without reading the enrollment", async () => {
    const client = notificationClient(false);
    const sendTemplateEmail = vi.fn();
    const response = await handler("notify-matricula", { createClient: () => client, sendTemplateEmail })(new Request("https://app.test", { method: "POST", headers: { "x-notification-token": token }, body: JSON.stringify({ record: { id } }) }));
    expect(response.status).toBe(401);
    expect(client.from).not.toHaveBeenCalledWith("matriculas");
    expect(sendTemplateEmail).not.toHaveBeenCalled();
  });
  it("uses the saved enrollment and consumes the credential after sending", async () => {
    const client = notificationClient(true);
    const sendTemplateEmail = vi.fn().mockResolvedValue({ sent: true });
    const response = await handler("notify-matricula", { createClient: () => client, sendTemplateEmail })(new Request("https://app.test", { method: "POST", headers: { "x-notification-token": token }, body: JSON.stringify({ record: { id, nome_completo: "Falsificado", vendedor_id: token, valor_total: 1 } }) }));
    expect(response.status).toBe(200);
    expect(sendTemplateEmail).toHaveBeenCalledWith("nova-matricula", "recipient@example.test", expect.objectContaining({ templateData: expect.objectContaining({ nome: "Aluno salvo", vendedor: "—" }), idempotencyKey: `nova-matricula-${id}-0` }));
    expect(client.from.mock.calls.filter(([table]) => table === "matricula_notification_jobs")).toHaveLength(2);
  });
});

describe("retired public admin bootstrap", () => {
  it("rejects setup without creating an account or granting a role", async () => {
    const createClient = vi.fn();
    const response = await handler("seed-admin", { createClient })(new Request("https://app.test", { method: "POST", body: JSON.stringify({ email: "attacker@example.test", password: "test-value" }) }));
    expect(response.status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });
});

describe("safe seller registration errors", () => {
  it("never returns database constraint names for duplicate seller details", async () => {
    const from = (table: string) => {
      const chain: any = { select: () => chain, eq: () => chain, single: async () => ({ data: { role: "admin" } }),
        insert: async () => table === "vendedores" ? { error: { code: "23505", message: "duplicate key violates vendedores_codigo_ref_key" } } : { error: null } };
      return chain;
    };
    const client = { from, auth: { getUser: async () => ({ data: { user: { id } } }), admin: { listUsers: async () => ({ data: { users: [{ id, email: "seller@example.test" }] } }), updateUserById: async () => ({ error: null }) } } };
    const response = await handler("create-vendedor", { createClient: () => client })(new Request("https://app.test", { method: "POST", headers: { Authorization: "Bearer test-only" }, body: JSON.stringify({ nome: "Ana", email: "seller@example.test", password: "test-value", whatsapp: "11999999999", cpf: "12345678901", chave_pix: "test", codigo_ref: "ana" }) }));
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("vendedores_codigo_ref_key");
  });
});