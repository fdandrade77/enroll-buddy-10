import { useEffect, useState, type ReactNode } from "react";
import { enrollmentExportCsv, readExportPages } from "@/lib/enrollment-export";
import { enrollmentCommission, sellerNetCommission } from "@/lib/commission";
import { supabase } from "@/integrations/supabase/client";
import { StatCard } from "@/components/StatCard";
import { FileText, CheckCircle, XCircle, DollarSign, TrendingUp, Users, UserCheck, ArrowUpDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function AdminDashboard() {
  const [matriculas, setMatriculas] = useState<any[]>([]);
  const [vendedores, setVendedores] = useState<any[]>([]);
  const [cursos, setCursos] = useState<any[]>([]);
  const [filtroVendedor, setFiltroVendedor] = useState("all");
  const [filtroCurso, setFiltroCurso] = useState("all");
  const [filtroStatus, setFiltroStatus] = useState("all");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sortField, setSortField] = useState<string>("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [trafegoMes, setTrafegoMes] = useState<Record<string, string>>({});

  const fetchData = async () => {
    const [mRes, vRes, cRes] = await Promise.all([
      supabase.from("matriculas").select("*, cursos(nome, comissao_primeira_parcela, valor_total, max_parcelas), vendedores(codigo_ref, user_id, modelo_comissao, comissao_percentual, profiles:user_id(nome))"),
      supabase.from("vendedores").select("*, profiles:user_id(nome)"),
      supabase.from("cursos").select("*"),
    ]);

    setMatriculas(mRes.data ?? []);
    setVendedores(vRes.data ?? []);
    setCursos(cRes.data ?? []);
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = matriculas.filter((m) => {
    if (filtroVendedor !== "all" && m.vendedor_id !== filtroVendedor) return false;
    if (filtroCurso !== "all" && m.curso_id !== filtroCurso) return false;
    if (filtroStatus !== "all" && m.status !== filtroStatus) return false;
    if (dataInicio && m.criado_em < dataInicio) return false;
    if (dataFim && m.criado_em > dataFim + "T23:59:59") return false;
    return true;
  });

  const filteredVendedores = filtered.filter(m => m.vendedor_id && !m.indicador_id);
  const filteredIndicacoes = filtered.filter(m => m.indicador_id);
  const totalPago = filtered.filter((m) => m.status === "pago").length;
  const totalNaoPago = filtered.filter((m) => m.status === "nao_pago").length;

  const comissaoFixaTotal = filteredVendedores
    .filter(m => (m.vendedores?.modelo_comissao ?? "fixo") === "fixo")
    .reduce((sum, m) => sum + enrollmentCommission(m), 0);

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === "pago" ? "nao_pago" : "pago";
    const { error } = await supabase.from("matriculas").update({ status: newStatus }).eq("id", id);
    if (error) { toast.error("Erro ao atualizar status"); return; }

    // O status altera a comissão percentual; a fixa continua contando por venda.
    setMatriculas(current => current.map(m => m.id === id ? { ...m, status: newStatus } : m));
    toast.success(newStatus === "pago" ? "Pagamento confirmado" : "Pagamento removido");

    // A regra de cashback das indicações continua inalterada.
    if (newStatus === "pago") {
      const matricula = matriculas.find(m => m.id === id);
      if (matricula?.indicador_id) {
        const { data: existing } = await supabase
          .from("cashbacks")
          .select("id")
          .eq("matricula_id", id)
          .maybeSingle();

        if (!existing) {
          const valorCashback = enrollmentCommissionValueForCashback(matricula);
          await supabase.from("cashbacks").insert({
            indicador_id: matricula.indicador_id,
            matricula_id: id,
            valor: valorCashback,
            status: "pendente",
          } as any);
          toast.success("Cashback gerado (20% da parcela)!");
        }
      }
    }

    await fetchData();
  };

  const exportCSV = async () => {
    setExporting(true);
    try {
      const allMatriculas = await readExportPages<any>((from, to) => {
        let query = supabase.from("matriculas").select("*, cursos(valor_total, max_parcelas)").order("id");
        if (filtroVendedor !== "all") query = query.eq("vendedor_id", filtroVendedor);
        if (filtroCurso !== "all") query = query.eq("curso_id", filtroCurso);
        if (filtroStatus !== "all") query = query.eq("status", filtroStatus as "pago" | "nao_pago");
        if (dataInicio) query = query.gte("criado_em", dataInicio);
        if (dataFim) query = query.lte("criado_em", dataFim + "T23:59:59");
        return query.range(from, to);
      });
      const csv = enrollmentExportCsv(allMatriculas);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "matriculas.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`${allMatriculas.length} matrículas exportadas`);
    } catch {
      toast.error("Não foi possível exportar a lista completa. Tente novamente.");
    } finally {
      setExporting(false);
    }
  };

  const comissaoPorVendedor = vendedores.map((v) => {
    const ms = filteredVendedores.filter((m) => m.vendedor_id === v.id);
    const pagas = ms.filter(m => m.status === "pago").length;
    const comissao = ms.reduce((sum, m) => sum + enrollmentCommission(m), 0);
    const trafego = Math.max(0, parseFloat(trafegoMes[v.id] || "0") || 0);
    const liquido = sellerNetCommission(comissao, trafego);

    return {
      id: v.id,
      nome: v.profiles?.nome ?? v.codigo_ref,
      count: ms.length,
      pagas,
      modelo: v.modelo_comissao ?? "fixo",
      percentual: v.comissao_percentual ?? 15,
      comissao,
      trafego,
      liquido,
    };
  }).filter((v) => v.count > 0);

  const totalAPagarDia17 = comissaoPorVendedor.reduce((sum, v) => sum + v.liquido, 0);

  const toggleSort = (field: string) => {
    if (sortField === field) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const sortItems = (items: any[]) => {
    if (!sortField) return items;
    return [...items].sort((a, b) => {
      let valA: any, valB: any;
      switch (sortField) {
        case "nome": valA = a.nome_completo?.toLowerCase() ?? ""; valB = b.nome_completo?.toLowerCase() ?? ""; break;
        case "vendedor": valA = (a.vendedores?.profiles?.nome ?? a.vendedores?.codigo_ref ?? "").toLowerCase(); valB = (b.vendedores?.profiles?.nome ?? b.vendedores?.codigo_ref ?? "").toLowerCase(); break;
        case "vencimento": valA = a.data_vencimento ?? ""; valB = b.data_vencimento ?? ""; break;
        case "status": valA = a.status ?? ""; valB = b.status ?? ""; break;
        default: return 0;
      }
      if (valA < valB) return sortDir === "asc" ? -1 : 1;
      if (valA > valB) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  };

  const SortHeader = ({ field, children }: { field: string; children: ReactNode }) => (
    <th
      className="text-left p-3 text-muted-foreground font-medium cursor-pointer select-none hover:text-foreground transition-colors"
      onClick={() => toggleSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        <ArrowUpDown className={`h-3 w-3 ${sortField === field ? "text-foreground" : "text-muted-foreground/50"}`} />
      </span>
    </th>
  );

  const renderMatriculaTable = (items: any[], title: string, icon: ReactNode) => {
    const sorted = sortItems(items);
    return (
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          {icon}
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <span className="text-xs text-muted-foreground ml-auto">{items.length} matrícula(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <SortHeader field="nome">Nome</SortHeader>
                <th className="text-left p-3 text-muted-foreground font-medium">Curso</th>
                <SortHeader field="vendedor">{title === "Matrículas por Indicação" ? "Indicador" : "Vendedor"}</SortHeader>
                <th className="text-left p-3 text-muted-foreground font-medium">Tipo Pgto</th>
                <th className="text-left p-3 text-muted-foreground font-medium">Parcelas</th>
                <SortHeader field="vencimento">Vencimento</SortHeader>
                <th className="text-left p-3 text-muted-foreground font-medium">Valor</th>
                <th className="text-left p-3 text-muted-foreground font-medium">Comissão</th>
                <SortHeader field="status">Status</SortHeader>
                <th className="text-left p-3 text-muted-foreground font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((m) => (
                <tr key={m.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                  <td className="p-3 text-foreground">{m.nome_completo}</td>
                  <td className="p-3 text-foreground">{m.cursos?.nome}</td>
                  <td className="p-3 text-foreground">{m.vendedores?.profiles?.nome ?? m.vendedores?.codigo_ref ?? "—"}</td>
                  <td className="p-3 text-foreground">{m.tipo_pagamento === "a_vista" ? "À vista" : "Parcelado"}</td>
                  <td className="p-3 text-foreground">{m.quantidade_parcelas ?? "-"}</td>
                  <td className="p-3 text-foreground">{m.data_vencimento}</td>
                  <td className="p-3 text-foreground">R$ {Number(m.valor_total).toFixed(2)}</td>
                  <td className="p-3 text-foreground font-medium">R$ {enrollmentCommission(m).toFixed(2)}</td>
                  <td className="p-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      m.status === "pago" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
                    }`}>
                      {m.status === "pago" ? "Pago" : "Não pago"}
                    </span>
                  </td>
                  <td className="p-3">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => toggleStatus(m.id, m.status)}>
                      {m.status === "pago" ? "Não pago" : "Pago"}
                    </Button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">Nenhuma matrícula encontrada</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="text-2xl font-bold text-foreground">Dashboard Admin</h1>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <StatCard title="Total Matrículas" value={filtered.length} icon={FileText} />
        <StatCard title="Pagas" value={totalPago} icon={CheckCircle} variant="success" />
        <StatCard title="Não Pagas" value={totalNaoPago} icon={XCircle} variant="destructive" />
        <StatCard title="Comissão Fixa" value={`R$ ${comissaoFixaTotal.toFixed(2)}`} icon={DollarSign} variant="warning" />
        <StatCard title="A Pagar dia 17" value={`R$ ${totalAPagarDia17.toFixed(2)}`} icon={TrendingUp} variant="default" />
      </div>

      <div className="bg-card border border-border rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Vendedor</label>
            <Select value={filtroVendedor} onValueChange={setFiltroVendedor}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {vendedores.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.profiles?.nome ?? v.codigo_ref}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Curso</label>
            <Select value={filtroCurso} onValueChange={setFiltroCurso}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {cursos.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Status</label>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="nao_pago">Não pago</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Data início</label>
            <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Data fim</label>
            <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <Button onClick={() => setShowResults(true)}>Filtrar</Button>
        <Button variant="outline" onClick={exportCSV} disabled={!showResults || exporting}>{exporting ? "Exportando..." : "Exportar CSV"}</Button>
      </div>

      {showResults && (
        <>
          {comissaoPorVendedor.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-6">
              <h2 className="text-lg font-semibold text-foreground">Fechamento dia 17 — A Pagar por Vendedor</h2>
              <p className="text-sm text-muted-foreground mt-1 mb-4">Comissão fixa por venda, mesmo sem pagamento. Comissão percentual somente para matrículas pagas. O tráfego informado é descontado do líquido.</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-3 text-muted-foreground font-medium">Vendedor</th>
                      <th className="text-left p-3 text-muted-foreground font-medium">Modelo</th>
                      <th className="text-left p-3 text-muted-foreground font-medium">Vendas / Pagas</th>
                      <th className="text-left p-3 text-muted-foreground font-medium">Comissão</th>
                      <th className="text-left p-3 text-muted-foreground font-medium">Tráfego do mês</th>
                      <th className="text-left p-3 text-muted-foreground font-medium">Líquido dia 17</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comissaoPorVendedor.map((v) => (
                      <tr key={v.id} className="border-b border-border">
                        <td className="p-3 text-foreground">{v.nome}</td>
                        <td className="p-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            v.modelo === "parcelado" ? "bg-blue-500/10 text-blue-600" : "bg-amber-500/10 text-amber-600"
                          }`}>
                            {v.modelo === "parcelado" ? `${v.percentual}% por parcela` : "Fixo por venda"}
                          </span>
                        </td>
                        <td className="p-3 text-foreground">{v.modelo === "fixo" ? `${v.count} venda(s)` : `${v.pagas} de ${v.count}`}</td>
                        <td className="p-3 text-foreground">R$ {v.comissao.toFixed(2)}</td>
                        <td className="p-3">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="R$ 0,00"
                            aria-label={`Tráfego do mês de ${v.nome}`}
                            className="h-8 w-28"
                            value={trafegoMes[v.id] ?? ""}
                            onChange={(e) => setTrafegoMes(current => ({ ...current, [v.id]: e.target.value }))}
                          />
                        </td>
                        <td className={`p-3 font-bold ${v.liquido >= 0 ? "text-success" : "text-destructive"}`}>R$ {v.liquido.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {renderMatriculaTable(filteredVendedores, "Matrículas por Vendedor", <Users className="h-5 w-5 text-primary" />)}
          {filteredIndicacoes.length > 0 && renderMatriculaTable(filteredIndicacoes, "Matrículas por Indicação", <UserCheck className="h-5 w-5 text-amber-500" />)}
        </>
      )}
    </div>
  );
}

function enrollmentCommissionValueForCashback(matricula: any): number {
  const qtdParcelas = matricula.quantidade_parcelas ?? 1;
  const valorParcela = Number(matricula.valor_total) / qtdParcelas;
  return Number((valorParcela * 0.20).toFixed(2));
}
