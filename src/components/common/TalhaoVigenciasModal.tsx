import React, { useEffect, useState } from "react";
import {
  Calendar,
  CalendarOff,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileCode,
  History,
  Loader2,
  MapPin,
  RotateCcw,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { KmlLinkField } from "@/components/common/KmlLinkField";
import type { ParsedKmlData } from "@/lib/kml-parser";
import {
  api,
  type Field,
  type PivotTalhao,
  type StatusVigenciaTalhao,
  type TalhaoVigenciaItem,
} from "@/services/api";
import {
  computeStatusVigencia,
  formatIsoDateBr,
  formatVigenciaResumo,
  getTodayIso,
  getVigenciaBadgeConfig,
} from "@/lib/vigencia";

export interface TalhaoVigenciasModalProps {
  open: boolean;
  onClose: () => void;
  tipo: "talhao_fisico" | "pivo_talhao";
  registro: (Field | PivotTalhao) | null;
  canEdit?: boolean;
  canDelete?: boolean;
  onChanged?: () => void;
}

type ActivePanel = "none" | "nova" | "encerrar" | "reativar";

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3) return getTodayIso();
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function TalhaoVigenciasModal({
  open,
  onClose,
  tipo,
  registro,
  canEdit = false,
  canDelete = false,
  onChanged,
}: TalhaoVigenciasModalProps) {
  const [vigencias, setVigencias] = useState<TalhaoVigenciaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanel>("none");
  const [currentRecord, setCurrentRecord] = useState<(Field | PivotTalhao) | null>(registro);

  // Form Nova Vigência / Reativação
  const [novaDataInicio, setNovaDataInicio] = useState(getTodayIso());
  const [novaAreaHa, setNovaAreaHa] = useState("");
  const [novoMotivo, setNovoMotivo] = useState("");
  const [novoKmlNome, setNovoKmlNome] = useState("");
  const [novoGeojson, setNovoGeojson] = useState<any>(null);
  const [novaAreaKmlHa, setNovaAreaKmlHa] = useState<number | null>(null);
  const [novoLat, setNovoLat] = useState<number | null>(null);
  const [novoLon, setNovoLon] = useState<number | null>(null);
  const [novoKmlConteudo, setNovoKmlConteudo] = useState("");

  // Form Encerrar Vigência
  const [encerrarDataFim, setEncerrarDataFim] = useState(getTodayIso());
  const [encerrarMotivo, setEncerrarMotivo] = useState("");
  const [encerrarSubdivisoes, setEncerrarSubdivisoes] = useState(true);

  useEffect(() => {
    setCurrentRecord(registro);
  }, [registro]);

  const loadVigencias = async (id: string) => {
    try {
      setLoading(true);
      const list =
        tipo === "talhao_fisico"
          ? await api.getFieldVigencias(id)
          : await api.getPivotTalhaoVigencias(id);
      setVigencias(Array.isArray(list) ? list : []);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar histórico de vigências.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && registro?.id) {
      setActivePanel("none");
      loadVigencias(registro.id);
    }
  }, [open, registro?.id, tipo]);

  if (!open || !currentRecord) return null;

  const statusAtual: StatusVigenciaTalhao = computeStatusVigencia(currentRecord);
  const statusBadge = getVigenciaBadgeConfig(statusAtual);
  const tituloEntidade = tipo === "talhao_fisico" ? "Talhão Físico" : "Talhão";

  const openNovaPanel = (mode: "nova" | "reativar") => {
    let defaultStart = getTodayIso();
    if (mode === "reativar" && currentRecord.data_fim_vigencia) {
      const nextDay = addDaysIso(currentRecord.data_fim_vigencia, 1);
      defaultStart = nextDay > defaultStart ? nextDay : defaultStart;
    }
    setNovaDataInicio(defaultStart);
    setNovaAreaHa(
      currentRecord.area_ha !== undefined && currentRecord.area_ha !== null
        ? String(currentRecord.area_ha)
        : ""
    );
    setNovoMotivo(mode === "reativar" ? "Reativação do talhão" : "");
    setNovoKmlNome(currentRecord.kml_nome || "");
    setNovoGeojson(currentRecord.geojson_geometria || null);
    setNovaAreaKmlHa(
      currentRecord.area_kml_ha !== undefined && currentRecord.area_kml_ha !== null
        ? Number(currentRecord.area_kml_ha)
        : null
    );
    setNovoLat(
      currentRecord.centroide_lat !== undefined && currentRecord.centroide_lat !== null
        ? Number(currentRecord.centroide_lat)
        : null
    );
    setNovoLon(
      currentRecord.centroide_lon !== undefined && currentRecord.centroide_lon !== null
        ? Number(currentRecord.centroide_lon)
        : null
    );
    setNovoKmlConteudo(currentRecord.kml_conteudo || "");
    setActivePanel(mode);
  };

  const openEncerrarPanel = () => {
    setEncerrarDataFim(getTodayIso());
    setEncerrarMotivo("");
    setEncerrarSubdivisoes(true);
    setActivePanel("encerrar");
  };

  const handleKmlChange = (parsed: ParsedKmlData | null) => {
    if (!parsed) {
      setNovoKmlNome("");
      setNovoGeojson(null);
      setNovaAreaKmlHa(null);
      setNovoLat(null);
      setNovoLon(null);
      setNovoKmlConteudo("");
      return;
    }
    setNovoKmlNome(parsed.kml_nome);
    setNovoGeojson(parsed.geojson_geometria);
    setNovaAreaKmlHa(parsed.area_ha);
    setNovoLat(parsed.center[0]);
    setNovoLon(parsed.center[1]);
    setNovoKmlConteudo(parsed.kml_conteudo || "");
  };

  const handleSubmitNova = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaDataInicio) {
      toast.error("Informe a data de início da nova vigência.");
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        data_inicio: novaDataInicio,
        area_ha: novaAreaHa !== "" ? parseFloat(novaAreaHa) : Number(currentRecord.area_ha || 0),
        kml_nome: novoKmlNome,
        geojson_geometria: novoGeojson,
        area_kml_ha: novaAreaKmlHa,
        centroide_lat: novoLat,
        centroide_lon: novoLon,
        kml_conteudo: novoKmlConteudo,
        motivo_alteracao: novoMotivo.trim(),
      };
      const isReativar = activePanel === "reativar";
      const res =
        tipo === "talhao_fisico"
          ? isReativar
            ? await api.reativarFieldVigencia(currentRecord.id, payload)
            : await api.createFieldNovaVigencia(currentRecord.id, payload)
          : isReativar
          ? await api.reativarPivotTalhaoVigencia(currentRecord.id, payload)
          : await api.createPivotTalhaoNovaVigencia(currentRecord.id, payload);

      setCurrentRecord(res.registro);
      setActivePanel("none");
      toast.success(
        isReativar
          ? `${tituloEntidade} ${currentRecord.codigo} reativado a partir de ${formatIsoDateBr(novaDataInicio)}.`
          : `Nova vigência criada a partir de ${formatIsoDateBr(novaDataInicio)}!`
      );
      await loadVigencias(currentRecord.id);
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao criar nova vigência.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitEncerrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!encerrarDataFim) {
      toast.error("Informe a data de encerramento da vigência.");
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        data_fim: encerrarDataFim,
        motivo_alteracao: encerrarMotivo.trim(),
        encerrar_subdivisoes: tipo === "talhao_fisico" ? encerrarSubdivisoes : false,
      };
      const res =
        tipo === "talhao_fisico"
          ? await api.encerrarFieldVigencia(currentRecord.id, payload)
          : await api.encerrarPivotTalhaoVigencia(currentRecord.id, payload);

      setCurrentRecord(res.registro);
      setActivePanel("none");

      const subMsg =
        res.resumo.subdivisoes_encerradas > 0
          ? ` (${res.resumo.subdivisoes_encerradas} subdivisão(ões) também encerrada(s))`
          : "";
      toast.success(
        `Vigência encerrada em ${formatIsoDateBr(encerrarDataFim)}${subMsg}.`
      );
      if (res.resumo.planos_futuros_count > 0) {
        toast.warning(
          `Atenção: existem ${res.resumo.planos_futuros_count} planejamento(s) com plantio posterior a ${formatIsoDateBr(encerrarDataFim)}. Verifique na tela de Planejamento.`
        );
      }
      await loadVigencias(currentRecord.id);
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao encerrar vigência.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteVigencia = async (vig: TalhaoVigenciaItem) => {
    if (!window.confirm("Deseja remover esta versão de vigência? Os campos atuais do cadastro serão recalculados automaticamente.")) {
      return;
    }
    try {
      setDeletingId(vig.id);
      const res =
        tipo === "talhao_fisico"
          ? await api.deleteFieldVigencia(currentRecord.id, vig.id)
          : await api.deletePivotTalhaoVigencia(currentRecord.id, vig.id);
      setCurrentRecord(res.registro);
      toast.success("Vigência removida com sucesso.");
      await loadVigencias(currentRecord.id);
      onChanged?.();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover vigência.");
    } finally {
      setDeletingId(null);
    }
  };

  const getVersionStatus = (v: TalhaoVigenciaItem): StatusVigenciaTalhao =>
    computeStatusVigencia({
      data_inicio_vigencia: v.data_inicio,
      data_fim_vigencia: v.data_fim,
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border/70 bg-muted/30 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0">
                <History className="size-4" />
              </div>
              <h2 className="text-base font-bold text-foreground truncate">
                Vigências · {currentRecord.codigo}
              </h2>
              <Badge variant="outline" className={`text-[11px] font-semibold gap-1.5 ${statusBadge.className}`}>
                <span className={`size-1.5 rounded-full ${statusBadge.dotClassName}`} />
                {statusBadge.label}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-10">
              <span>{tituloEntidade}</span>
              {currentRecord.fazenda_nome && (
                <span className="font-medium text-foreground/80">{currentRecord.fazenda_nome}</span>
              )}
              <span>Período: {formatVigenciaResumo(currentRecord)}</span>
            </p>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        {/* Action Toolbar */}
        {canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background/60 px-5 py-2.5">
            <span className="text-xs text-muted-foreground">
              Gerencie mudanças de área, KML, criação ou desativação preservando o histórico.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {statusAtual === "ENCERRADO" ? (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => openNovaPanel("reativar")}
                  disabled={submitting}
                >
                  <RotateCcw className="size-3.5" /> Reativar Vigência
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant={activePanel === "nova" ? "secondary" : "default"}
                    className="h-8 gap-1.5 text-xs"
                    onClick={() =>
                      activePanel === "nova" ? setActivePanel("none") : openNovaPanel("nova")
                    }
                    disabled={submitting}
                  >
                    <CalendarPlus className="size-3.5" /> Nova Vigência
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                    onClick={() =>
                      activePanel === "encerrar" ? setActivePanel("none") : openEncerrarPanel()
                    }
                    disabled={submitting}
                  >
                    <CalendarOff className="size-3.5" /> Encerrar Vigência
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Painel Inline: Nova Vigência / Reativação */}
          {(activePanel === "nova" || activePanel === "reativar") && (
            <form
              onSubmit={handleSubmitNova}
              className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  {activePanel === "reativar" ? (
                    <>
                      <RotateCcw className="size-4 text-primary" /> Reativar {tituloEntidade}
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="size-4 text-primary" /> Criar Nova Vigência (Área / KML)
                    </>
                  )}
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setActivePanel("none")}
                >
                  Cancelar
                </Button>
              </div>

              {activePanel === "nova" && (
                <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 px-3 py-2 text-xs text-sky-800 dark:text-sky-300">
                  A vigência atual será encerrada automaticamente em{" "}
                  <strong>{formatIsoDateBr(addDaysIso(novaDataInicio, -1))}</strong> e a nova versão passará a valer a partir de{" "}
                  <strong>{formatIsoDateBr(novaDataInicio)}</strong>.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Início da Nova Vigência *
                  </label>
                  <Input
                    type="date"
                    value={novaDataInicio}
                    onChange={(e) => setNovaDataInicio(e.target.value)}
                    required
                    className="h-9 bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Área (ha) nesta vigência
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={novaAreaHa}
                    onChange={(e) => setNovaAreaHa(e.target.value)}
                    placeholder="Ex: 112.50"
                    className="h-9 bg-background"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Motivo da alteração
                </label>
                <Input
                  value={novoMotivo}
                  onChange={(e) => setNovoMotivo(e.target.value)}
                  placeholder="Ex: Redimensionamento do pivô, novo KML após reforma, reativação..."
                  className="h-9 bg-background"
                />
              </div>

              <div className="rounded-lg border border-border/70 bg-background p-3">
                <KmlLinkField
                  kmlNome={novoKmlNome}
                  areaKmlHa={novaAreaKmlHa}
                  centroideLat={novoLat}
                  centroideLon={novoLon}
                  geojsonGeometria={novoGeojson}
                  codigoPivo={currentRecord.codigo}
                  fazendaCodigoOrName={currentRecord.fazenda_nome || ""}
                  onKmlChange={handleKmlChange}
                  onApplyArea={(area) => setNovaAreaHa(String(area))}
                  disabled={submitting}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActivePanel("none")}
                  disabled={submitting}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={submitting} className="gap-1.5">
                  {submitting && <Loader2 className="size-3.5 animate-spin" />}
                  {activePanel === "reativar" ? "Confirmar Reativação" : "Salvar Nova Vigência"}
                </Button>
              </div>
            </form>
          )}

          {/* Painel Inline: Encerrar Vigência */}
          {activePanel === "encerrar" && (
            <form
              onSubmit={handleSubmitEncerrar}
              className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <CalendarOff className="size-4 text-amber-600" /> Encerrar Vigência ({currentRecord.codigo})
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setActivePanel("none")}
                >
                  Cancelar
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                Após a data informada, o {tituloEntidade.toLowerCase()} não ficará disponível para novos planejamentos nem aparecerá como área livre no Cockpit ou Mapa, preservando todo o histórico anterior.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Último dia de vigência *
                  </label>
                  <Input
                    type="date"
                    value={encerrarDataFim}
                    onChange={(e) => setEncerrarDataFim(e.target.value)}
                    required
                    className="h-9 bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Motivo do encerramento
                  </label>
                  <Input
                    value={encerrarMotivo}
                    onChange={(e) => setEncerrarMotivo(e.target.value)}
                    placeholder="Ex: Pivô desmontado, área desmembrada..."
                    className="h-9 bg-background"
                  />
                </div>
              </div>

              {tipo === "talhao_fisico" && (
                <label className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-background/80 p-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={encerrarSubdivisoes}
                    onChange={(e) => setEncerrarSubdivisoes(e.target.checked)}
                    className="mt-0.5 rounded border-input accent-primary"
                  />
                  <span>
                    <strong className="text-foreground">Encerrar também as subdivisões (Talhões) vinculadas</strong> na mesma data ({formatIsoDateBr(encerrarDataFim)}).
                  </span>
                </label>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  Planejamentos já cadastrados no passado continuam intactos.
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActivePanel("none")}
                    disabled={submitting}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={submitting}
                    className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    {submitting && <Loader2 className="size-3.5 animate-spin" />}
                    Confirmar Encerramento
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* Timeline de Vigências */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Linha do Tempo de Versões ({vigencias.length})
              </h3>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" /> Carregando vigências...
              </div>
            ) : vigencias.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                Nenhuma versão de vigência registrada ainda.
              </div>
            ) : (
              <div className="relative pl-5 space-y-3 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                {vigencias.map((vig, idx) => {
                  const st = getVersionStatus(vig);
                  const badge = getVigenciaBadgeConfig(st);
                  const isCurrent = st === "VIGENTE";
                  const iniFmt = vig.data_inicio ? formatIsoDateBr(vig.data_inicio) : "Início histórico";
                  const fimFmt = vig.data_fim ? formatIsoDateBr(vig.data_fim) : "Atual (em aberto)";

                  return (
                    <div
                      key={vig.id}
                      className={`relative rounded-xl border p-3.5 transition-colors ${
                        isCurrent
                          ? "border-emerald-500/35 bg-emerald-500/[0.04]"
                          : "border-border/80 bg-background"
                      }`}
                    >
                      <span
                        className={`absolute -left-[21px] top-4 size-3 rounded-full ring-4 ring-card ${badge.dotClassName}`}
                      />

                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                              <Calendar className="size-3.5 text-muted-foreground" />
                              {iniFmt} → {fimFmt}
                            </span>
                            <Badge variant="outline" className={`text-[10px] py-0 h-5 font-semibold ${badge.className}`}>
                              {badge.label}
                            </Badge>
                            {idx === 0 && (
                              <Badge variant="outline" className="text-[10px] py-0 h-5 bg-primary/5 text-primary border-primary/20">
                                Mais recente
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-0.5">
                            <span className="font-semibold text-foreground">
                              Área: {Number(vig.area_ha || 0).toFixed(2)} ha
                            </span>
                            {vig.kml_nome ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                <FileCode className="size-3" />
                                {vig.kml_nome}
                                {vig.area_kml_ha ? ` (${Number(vig.area_kml_ha).toFixed(2)} ha)` : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-muted-foreground/80">
                                <MapPin className="size-3" /> Sem KML
                              </span>
                            )}
                            {tipo === "pivo_talhao" && vig.pivo_fisico_codigo && (
                              <span>Talhão Físico: <strong>{vig.pivo_fisico_codigo}</strong></span>
                            )}
                          </div>

                          {vig.motivo_alteracao && (
                            <p className="text-xs text-foreground/85 pt-1">
                              <span className="text-muted-foreground">Motivo:</span> {vig.motivo_alteracao}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-0.5">
                            {vig.criado_por_nome && (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="size-3 text-muted-foreground/70" />
                                {vig.criado_por_nome}
                              </span>
                            )}
                            {vig.criado_em && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3 text-muted-foreground/70" />
                                Registrado em {new Date(vig.criado_em).toLocaleString("pt-BR")}
                              </span>
                            )}
                          </div>
                        </div>

                        {canDelete && vigencias.length > 1 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                            title="Excluir esta versão de vigência"
                            disabled={deletingId === vig.id}
                            onClick={() => handleDeleteVigencia(vig)}
                          >
                            {deletingId === vig.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border/70 bg-muted/20 px-5 py-3">
          <Button variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
