import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CloudDownload, Search, RefreshCw, Loader2, Check, GitMerge, PlusCircle, Zap, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { api, type IntegracaoMergeConfig, type QueryParamItem } from "@/services/api";
import { SyncMergePanel } from "@/components/common/SyncMergePanel";
import {
  SortableTh,
  useTableSort,
  type SortableValue,
} from "@/components/common/SortableTableHeader";

function extractTextFromNode(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractTextFromNode).join(" ").trim();
  if (React.isValidElement(node)) {
    return extractTextFromNode((node.props as any)?.children);
  }
  return "";
}

export interface SyncColumnDef {
  header: string;
  accessor: (item: any) => React.ReactNode;
  sortValue?: (item: any) => SortableValue;
  className?: string;
  width?: string;
}

interface SincronizacaoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entidade:
    | "fazendas"
    | "safras"
    | "culturas"
    | "variedades"
    | "talhoes_fisicos"
    | "talhoes"
    | "parceiros"
    | "grupos_produto"
    | "produtos"
    | "operacoes"
    | "planejamento";
  titulo: string;
  descricao?: string;
  colunas: SyncColumnDef[];
  getKey?: (item: any) => string;
  onSuccess?: () => void;
}

export function SincronizacaoModal({
  open,
  onOpenChange,
  entidade,
  titulo,
  descricao = "Consulte e selecione os registros retornados pela API externa para importar no sistema.",
  colunas,
  getKey = (item: any) => String(item?.["id_externo"] || item?.["filial"] || item?.["codigo"] || item?.["nome"] || item?.["descricao"] || Math.random()),
  onSuccess,
}: SincronizacaoModalProps) {
  const [queryInput, setQueryInput] = useState("");
  const [candidates, setCandidates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [syncMode, setSyncMode] = useState<"inclusao" | "merge">("inclusao");
  const [mergeConfig, setMergeConfig] = useState<IntegracaoMergeConfig | null>(null);
  const [queryParamsConfig, setQueryParamsConfig] = useState<QueryParamItem[]>([]);
  const [queryParamValues, setQueryParamValues] = useState<Record<string, string>>({});
  const [isLoadingConfig, setIsLoadingConfig] = useState(false);
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);
  const [mergeTrigger, setMergeTrigger] = useState(0);

  const promptQueryParams = useMemo(
    () => queryParamsConfig.filter((p) => p.tipo_valor === "SOLICITAR"),
    [queryParamsConfig]
  );
  const hasPromptParams = promptQueryParams.length > 0;

  const validatePromptParams = (valuesOverride?: Record<string, string>) => {
    const vals = valuesOverride ?? queryParamValues;
    for (const p of promptQueryParams) {
      if (p.obrigatorio && !(vals[p.chave] || "").trim()) {
        toast.warning(
          `Informe o parâmetro obrigatório "${p.rotulo || p.chave}" antes de consultar a API.`
        );
        return false;
      }
    }
    return true;
  };

  const fetchCandidates = async (
    filtroTexto: string,
    valuesOverride?: Record<string, string>,
    skipValidation = false
  ) => {
    const valsToSend = valuesOverride ?? queryParamValues;
    if (!skipValidation && !validatePromptParams(valsToSend)) {
      return;
    }
    setIsLoading(true);
    try {
      const res = await api.consultarCandidatosIntegracao(
        entidade,
        filtroTexto.trim(),
        valsToSend
      );
      setCandidates(res.itens || []);
      setHasFetchedOnce(true);
      if (res.config_merge) {
        setMergeConfig(res.config_merge);
      }
      if (res.parametros_query) {
        setQueryParamsConfig(res.parametros_query);
      }
    } catch (err: any) {
      toast.error(err?.message || `Erro ao consultar candidatos de ${titulo}.`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecutarConsultaComParametros = () => {
    if (!validatePromptParams()) return;
    if (syncMode === "merge") {
      setMergeTrigger((n) => n + 1);
    } else {
      fetchCandidates(queryInput, queryParamValues, true);
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSelectedKeys(new Set());
    setQueryInput("");
    setCandidates([]);
    setHasFetchedOnce(false);
    setMergeTrigger(0);
    setIsLoadingConfig(true);

    (async () => {
      try {
        const cfgRes = await api.getConfigSincronizacaoIntegracao(entidade);
        if (cancelled) return;
        const cfgMerge = cfgRes.config_merge;
        const qParams = cfgRes.parametros_query || cfgMerge?.parametros_query || [];
        setMergeConfig(cfgMerge);
        setQueryParamsConfig(qParams);

        const initVals: Record<string, string> = {};
        for (const p of qParams) {
          if (p.tipo_valor === "SOLICITAR") {
            initVals[p.chave] = p.valor || "";
          }
        }
        setQueryParamValues(initVals);

        const nextMode: "inclusao" | "merge" =
          cfgMerge?.modo_sem_equivalencia === "FLUXO_CONFIRMACAO" ? "merge" : "inclusao";
        setSyncMode(nextMode);

        const hasPrompts = qParams.some((p) => p.tipo_valor === "SOLICITAR");
        if (!hasPrompts && nextMode === "inclusao") {
          setIsLoadingConfig(false);
          await fetchCandidates("", initVals, true);
          return;
        }
      } catch {
        if (!cancelled) {
          setSyncMode("inclusao");
          setQueryParamsConfig([]);
          setQueryParamValues({});
          setIsLoadingConfig(false);
          await fetchCandidates("", {}, true);
          return;
        }
      }
      if (!cancelled) {
        setIsLoadingConfig(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, entidade]);

  const visibleCandidates = useMemo(() => {
    if (!queryInput.trim()) return candidates;
    const q = queryInput.trim().toLowerCase();
    return candidates.filter((item: any) => {
      const values = Object.values(item || {}).join(" ").toLowerCase();
      return values.includes(q);
    });
  }, [candidates, queryInput]);

  const syncSortAccessors = useMemo(() => {
    const map: Record<string, (item: any) => SortableValue> = {
      situacao: (item: any) => (item?.["ja_cadastrado"] ? "Já cadastrado" : "Novo"),
    };
    colunas.forEach((col, idx) => {
      map[`col_${idx}`] = (item: any) =>
        col.sortValue ? col.sortValue(item) : extractTextFromNode(col.accessor(item));
    });
    return map;
  }, [colunas]);

  const {
    sortedItems: sortedCandidates,
    sortKey: syncSortKey,
    sortDir: syncSortDir,
    toggleSort: toggleSyncSort,
  } = useTableSort(visibleCandidates, syncSortAccessors);

  const toggleSelection = (item: any) => {
    const key = getKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    if (visibleCandidates.length === 0) return;
    const allVisibleSelected = visibleCandidates.every((item) =>
      selectedKeys.has(getKey(item))
    );
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleCandidates.forEach((item) => next.delete(getKey(item)));
      } else {
        visibleCandidates.forEach((item) => next.add(getKey(item)));
      }
      return next;
    });
  };

  const handleImportSelected = async () => {
    const selectedItems = candidates.filter((item) => selectedKeys.has(getKey(item)));
    if (selectedItems.length === 0) {
      toast.warning("Selecione ao menos um registro para importar.");
      return;
    }

    setIsImporting(true);
    try {
      const res = await api.importarCandidatosIntegracao(entidade, {
        itens: selectedItems,
        sobrescrever_existentes: overwriteExisting,
      });

      const errosList = Array.isArray((res as any).erros) ? (res as any).erros : [];
      if (errosList.length > 0 && res.total_criados === 0 && res.total_atualizados === 0) {
        const firstErr = errosList[0];
        const errMsg =
          typeof firstErr === "string"
            ? firstErr
            : firstErr?.erro || firstErr?.detail || JSON.stringify(firstErr);
        toast.error(`Falha ao importar (${errosList.length} erro(s)): ${errMsg}`);
      } else if (errosList.length > 0) {
        const firstErr = errosList[0];
        const errMsg =
          typeof firstErr === "string" ? firstErr : firstErr?.erro || "";
        toast.warning(
          `Importação parcial: ${res.total_criados} criado(s), ${res.total_atualizados} atualizado(s), ${errosList.length} erro(s)${errMsg ? ` — ${errMsg}` : ""}.`
        );
      } else {
        toast.success(
          `Importação concluída: ${res.total_criados} criado(s), ${res.total_atualizados} atualizado(s), ${res.total_ignorados} inalterado(s).`
        );
      }
      onOpenChange(false);
      setSelectedKeys(new Set());
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao importar registros selecionados.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${
          syncMode === "merge"
            ? "max-w-[96vw] sm:max-w-[96vw] xl:max-w-[1520px] w-[96vw] h-[92vh] max-h-[92vh]"
            : "max-w-5xl sm:max-w-5xl w-[95vw] max-h-[90vh]"
        } rounded-2xl border border-border shadow-2xl p-0 overflow-hidden bg-card flex flex-col`}
      >
        <DialogHeader className="p-4 sm:p-5 border-b border-border/80 bg-muted/20 shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <DialogTitle className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                <CloudDownload className="size-5 text-primary" />
                {titulo}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {descricao}
              </DialogDescription>
            </div>
          </div>

          {/* Seletor de Modo: no Fluxo de Confirmação tudo passa pela conciliação; na Inclusão Direta ambos os modos ficam acessíveis */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {mergeConfig?.modo_sem_equivalencia === "FLUXO_CONFIRMACAO" ? (
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  variant="outline"
                  className="text-[11px] font-semibold bg-primary/10 text-primary border-primary/30 gap-1.5 py-1 px-2.5"
                >
                  <GitMerge className="size-3.5" />
                  Fluxo de Confirmação (Conciliação / Merge) ativo nesta API
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  Todos os itens passam por revisão antes de incluir ou atualizar.
                </span>
              </div>
            ) : (
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setSyncMode("inclusao")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    syncMode === "inclusao"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <PlusCircle className="size-3.5" />
                  Inclusão / Atualização Direta
                </button>
                <button
                  type="button"
                  onClick={() => setSyncMode("merge")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    syncMode === "merge"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <GitMerge className="size-3.5" />
                  Alteração / Merge
                </button>
              </div>
            )}

            {(mergeConfig?.regras_automaticas || []).filter((r) => r.ativa).length > 0 && (
              <Badge
                variant="outline"
                className="text-[10px] font-semibold bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/35 gap-1"
              >
                <Zap className="size-3" />
                {(mergeConfig?.regras_automaticas || []).filter((r) => r.ativa).length} regra(s) automática(s) ativa(s)
              </Badge>
            )}
          </div>
          {/* Barra de Parâmetros Query solicitados no momento da sincronização */}
          {hasPromptParams && (
            <div className="rounded-lg border border-primary/30 bg-primary/[0.04] p-3 space-y-2 mt-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                  <SlidersHorizontal className="size-3.5 text-primary" />
                  Parâmetros da Consulta (Query GET)
                </span>
                <span className="text-[10.5px] text-muted-foreground">
                  Preencha os filtros abaixo e clique em <strong>Consultar API</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-end gap-2.5">
                {promptQueryParams.map((qp) => (
                  <div key={qp.chave} className="space-y-1 min-w-[150px] flex-1 max-w-[240px]">
                    <label className="text-[11px] font-semibold text-foreground block">
                      {qp.rotulo || qp.chave}
                      {qp.obrigatorio && <span className="text-destructive ml-0.5">*</span>}
                      <span className="text-[10px] font-mono text-muted-foreground font-normal ml-1">
                        ({qp.chave})
                      </span>
                    </label>
                    <Input
                      type={
                        qp.tipo_dado === "date"
                          ? "date"
                          : qp.tipo_dado === "number"
                            ? "number"
                            : "text"
                      }
                      value={queryParamValues[qp.chave] ?? ""}
                      onChange={(e) =>
                        setQueryParamValues((prev) => ({
                          ...prev,
                          [qp.chave]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          handleExecutarConsultaComParametros();
                        }
                      }}
                      placeholder={`Informe ${qp.rotulo || qp.chave}...`}
                      className="h-8 text-xs bg-background"
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExecutarConsultaComParametros}
                  disabled={isLoading || isLoadingConfig}
                  className="h-8 px-3.5 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
                >
                  {isLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  Consultar API
                </Button>
              </div>
            </div>
          )}
        </DialogHeader>

        {isLoadingConfig ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span>Carregando configurações da integração...</span>
          </div>
        ) : syncMode === "merge" ? (
          <SyncMergePanel
            entidade={entidade}
            titulo={titulo}
            onClose={() => onOpenChange(false)}
            onSuccess={onSuccess}
            queryParams={queryParamValues}
            autoFetch={!hasPromptParams}
            fetchTrigger={mergeTrigger}
            validateQueryParams={() => validatePromptParams()}
          />
        ) : (
        <>
        <div className="p-4 sm:p-5 space-y-3.5 overflow-hidden flex-1 flex flex-col">
          {/* Barra de Busca e Filtro */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por nome, código, ID externo ou outro dado..."
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    fetchCandidates(queryInput);
                  }
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fetchCandidates(queryInput)}
              disabled={isLoading}
              className="h-9 px-3.5 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
            >
              {isLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Pesquisar
            </Button>
          </div>

          {/* Resumo e Opção de Sobrescrever */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted-foreground shrink-0 px-1">
            <div className="flex items-center gap-2">
              <span>
                Exibindo <strong className="text-foreground">{visibleCandidates.length}</strong> registro(s)
              </span>
              {selectedKeys.size > 0 && (
                <Badge variant="default" className="text-[10px] font-bold">
                  {selectedKeys.size} selecionado(s)
                </Badge>
              )}
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-foreground hover:text-primary transition-colors">
              <input
                type="checkbox"
                checked={overwriteExisting}
                onChange={(e) => setOverwriteExisting(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
              />
              <span>
                Atualizar registros existentes (mesmo ID Externo)
                {mergeConfig && (
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    — apenas nos {mergeConfig.campos_alteracao_permitidos?.length ?? 0} campo(s) permitidos na API
                  </span>
                )}
              </span>
            </label>
          </div>

          {/* Tabela de Candidatos */}
          <div className="border border-border/80 rounded-xl overflow-hidden flex-1 flex flex-col min-h-[260px] max-h-[420px]">
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/80 border-b border-border/80 text-[10px] font-bold text-muted-foreground uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          visibleCandidates.length > 0 &&
                          visibleCandidates.every((item) => selectedKeys.has(getKey(item)))
                        }
                        onChange={handleToggleSelectAllVisible}
                        className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
                        title="Selecionar todos visíveis"
                      />
                    </th>
                    {colunas.map((col, idx) => (
                      <SortableTh
                        key={idx}
                        columnKey={`col_${idx}`}
                        sortKey={syncSortKey}
                        sortDir={syncSortDir}
                        onSort={toggleSyncSort}
                        className={`py-2.5 px-3 ${col.className || ""} ${col.width ? `w-[${col.width}]` : ""}`}
                      >
                        {col.header}
                      </SortableTh>
                    ))}
                    <SortableTh
                      columnKey="situacao"
                      sortKey={syncSortKey}
                      sortDir={syncSortDir}
                      onSort={toggleSyncSort}
                      align="center"
                      className="py-2.5 px-3 w-28 text-center"
                    >
                      Situação
                    </SortableTh>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isLoading ? (
                    <tr>
                      <td colSpan={colunas.length + 2} className="py-16 text-center text-muted-foreground">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 className="size-5 animate-spin text-primary" />
                          <span>Consultando registros via API configurada...</span>
                        </div>
                      </td>
                    </tr>
                  ) : !hasFetchedOnce && hasPromptParams ? (
                    <tr>
                      <td colSpan={colunas.length + 2} className="py-12 text-center text-muted-foreground">
                        Preencha os parâmetros de consulta acima e clique em <strong className="text-foreground">"Consultar API"</strong> para buscar os registros.
                      </td>
                    </tr>
                  ) : sortedCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={colunas.length + 2} className="py-12 text-center text-muted-foreground">
                        Nenhum registro encontrado para a integração de {titulo}.
                      </td>
                    </tr>
                  ) : (
                    sortedCandidates.map((item: any) => {
                      const key = getKey(item);
                      const isSelected = selectedKeys.has(key);
                      return (
                        <tr
                          key={key}
                          onClick={() => toggleSelection(item)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted/40"
                          }`}
                        >
                          <td
                            className="py-2 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelection(item)}
                              className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
                            />
                          </td>
                          {colunas.map((col, cIdx) => (
                            <td key={cIdx} className={`py-2 px-3 ${col.className || ""}`}>
                              {col.accessor(item)}
                            </td>
                          ))}
                          <td className="py-2 px-3 text-center">
                            {item?.["ja_cadastrado"] ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                              >
                                Já cadastrado
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                              >
                                Disponível
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isImporting}
            className="cursor-pointer text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleImportSelected}
            disabled={isImporting || selectedKeys.size === 0}
            className="font-semibold gap-1.5 cursor-pointer text-xs"
          >
            {isImporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Check className="size-3.5" />
            )}
            Importar Selecionados ({selectedKeys.size})
          </Button>
        </DialogFooter>
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}
