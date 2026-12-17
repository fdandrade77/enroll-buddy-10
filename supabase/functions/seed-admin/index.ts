// Bootstrap is retired: an administrator already exists. Subsequent accounts
// must use the authenticated, administrator-only create-admin function.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return new Response(JSON.stringify({ error: "Configuração inicial desativada" }), {
    status: 403,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});