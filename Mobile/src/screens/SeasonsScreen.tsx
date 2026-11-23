import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  ScrollView,
  RefreshControl,
  Modal,
  Switch,
  useWindowDimensions,
  Alert,
} from "react-native";
import {
  Calendar,
  Search,
  X,
  Building2,
  CalendarDays,
  Clock,
  RefreshCw,
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
} from "lucide-react-native";
import { MobileSeason, MobileFarm } from "../types";
import { localDb } from "../database/sqlite";
import { mobileApi } from "../services/api";

interface SeasonsScreenProps {
  onOpenNewPlan?: (seasonId?: string) => void;
}

export function SeasonsScreen({ onOpenNewPlan }: SeasonsScreenProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = screenWidth >= 768;

  const [seasons, setSeasons] = useState<MobileSeason[]>([]);
  const [farms, setFarms] = useState<MobileFarm[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("TODAS");

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSeason, setEditingSeason] = useState<MobileSeason | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formDataInicio, setFormDataInicio] = useState("");
  const [formDataFim, setFormDataFim] = useState("");
  const [formStatus, setFormStatus] = useState<"PLANEJAMENTO" | "EM_ANDAMENTO" | "ENCERRADA">("EM_ANDAMENTO");
  const [formAtiva, setFormAtiva] = useState(true);
  const [formFazendaId, setFormFazendaId] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de Exclusão
  const [seasonToDelete, setSeasonToDelete] = useState<MobileSeason | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async () => {
    try {
      const [sData, fData] = await Promise.all([
        mobileApi.getSeasons().catch(() => localDb.getSeasons()),
        mobileApi.getFarms().catch(() => localDb.getFarms()),
      ]);
      setSeasons(sData);
      setFarms(fData);
      await localDb.saveSeasons(sData);
    } catch (err) {
      console.warn("Erro ao carregar safras:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
  };

  const handleOpenCreate = () => {
    setEditingSeason(null);
    setFormNome("");
    const year = new Date().getFullYear();
    setFormDataInicio(`${year}-09-01`);
    setFormDataFim(`${year + 1}-06-30`);
    setFormStatus("EM_ANDAMENTO");
    setFormAtiva(true);
    setFormFazendaId("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (season: MobileSeason) => {
    setEditingSeason(season);
    setFormNome(season.nome || "");
    setFormDataInicio(season.data_inicio ? season.data_inicio.split("T")[0] : "");
    setFormDataFim(season.data_fim ? season.data_fim.split("T")[0] : "");
    setFormStatus((season.status as any) || "EM_ANDAMENTO");
    setFormAtiva(season.ativa ?? true);
    setFormFazendaId(season.fazenda || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenDelete = (season: MobileSeason) => {
    setSeasonToDelete(season);
  };

  const handleSaveSeason = async () => {
    setModalError(null);
    const cleanNome = formNome.trim().toUpperCase();
    const cleanInicio = formDataInicio.trim();
    const cleanFim = formDataFim.trim();

    if (!cleanNome) {
      setModalError("O nome da safra é obrigatório (ex: SAFRA 2025/2026).");
      return;
    }
    if (!cleanInicio || !/^\d{4}-\d{2}-\d{2}$/.test(cleanInicio)) {
      setModalError("Data de início inválida. Use o formato AAAA-MM-DD.");
      return;
    }
    if (!cleanFim || !/^\d{4}-\d{2}-\d{2}$/.test(cleanFim)) {
      setModalError("Data de término inválida. Use o formato AAAA-MM-DD.");
      return;
    }
    if (new Date(cleanInicio) >= new Date(cleanFim)) {
      setModalError("A data de início deve ser anterior à data de término.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<MobileSeason> = {
        nome: cleanNome,
        data_inicio: cleanInicio,
        data_fim: cleanFim,
        status: formStatus,
        ativa: formAtiva,
        fazenda: formFazendaId || null,
      };

      if (editingSeason) {
        const updated = await mobileApi.updateSeason(editingSeason.id, payload).catch(() => ({
          ...editingSeason,
          ...payload,
          id: editingSeason.id,
        } as MobileSeason));
        setSeasons((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        await localDb.saveLocalSeason(updated);
      } else {
        const created = await mobileApi.createSeason(payload).catch(() => ({
          id: `local-season-${Date.now()}`,
          ...payload,
        } as MobileSeason));
        setSeasons((prev) => [created, ...prev]);
        await localDb.saveLocalSeason(created);
      }

      setIsModalOpen(false);
    } catch (err: any) {
      setModalError(err?.message || "Não foi possível salvar a safra.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!seasonToDelete) return;
    setIsDeleting(true);
    try {
      await mobileApi.deleteSeason(seasonToDelete.id).catch(() => {});
      await localDb.deleteLocalSeason(seasonToDelete.id);
      setSeasons((prev) => prev.filter((s) => s.id !== seasonToDelete.id));
      setSeasonToDelete(null);
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Não foi possível excluir a safra.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredSeasons = seasons.filter((s) => {
    const matchesSearch = s.nome.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter === "TODAS") return true;
    if (statusFilter === "ATIVAS") return s.ativa;
    if (statusFilter === "EM_ANDAMENTO") return s.status === "EM_ANDAMENTO";
    if (statusFilter === "CONCLUIDAS") return s.status === "ENCERRADA";
    return true;
  });

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      const parts = dateStr.split("T")[0].split("-");
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const getStatusBadge = (status?: string, ativa?: boolean) => {
    if (status === "EM_ANDAMENTO" || (ativa && status !== "ENCERRADA")) {
      return {
        label: "Em Andamento",
        bg: "#ecfdf5",
        text: "#047857",
        border: "#10b981",
      };
    }
    if (status === "PLANEJADA" || status === "PLANEJAMENTO") {
      return {
        label: "Planejada",
        bg: "#eff6ff",
        text: "#1e40af",
        border: "#3b82f6",
      };
    }
    if (status === "ENCERRADA" || status === "CONCLUIDA") {
      return {
        label: "Concluída",
        bg: "#f8fafc",
        text: "#475569",
        border: "#cbd5e1",
      };
    }
    return {
      label: status || "Ativa",
      bg: "#f1f5f9",
      text: "#475569",
      border: "#cbd5e1",
    };
  };

  return (
    <View style={styles.container}>
      {/* 1. Header Padronizado e Responsivo */}
      <View style={styles.screenHeader}>
        <View style={styles.screenTitleRow}>
          <View style={styles.screenTitleGroup}>
            <View style={styles.screenIconBox}>
              <Calendar size={20} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.screenTitle} numberOfLines={1}>
                Gestão de Safras
              </Text>
              <Text style={styles.screenSubtitle} numberOfLines={1}>
                {seasons.length} ciclo(s) agrícola(s) cadastrado(s)
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.refreshButton}
              onPress={handleRefresh}
              disabled={loading}
              activeOpacity={0.7}
            >
              <RefreshCw size={16} color="#64748b" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.createButton}
              onPress={handleOpenCreate}
              activeOpacity={0.8}
            >
              <Plus size={16} color="#ffffff" />
              <Text style={styles.createButtonText}>Nova</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Barra de Busca Padronizada */}
        <View style={styles.searchBarContainer}>
          <View style={styles.searchBox}>
            <Search size={18} color="#94a3b8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar safra por nome ou ano agrícola..."
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={16} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 3. Filtros em Pills Padronizados */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterChipScroll}
          contentContainerStyle={styles.filterChipContent}
        >
          {[
            { id: "TODAS", label: "Todas" },
            { id: "ATIVAS", label: "Ativas" },
            { id: "EM_ANDAMENTO", label: "Em Andamento" },
            { id: "CONCLUIDAS", label: "Concluídas" },
          ].map((st) => (
            <TouchableOpacity
              key={st.id}
              style={[
                styles.chipPill,
                statusFilter === st.id && styles.chipPillActive,
              ]}
              onPress={() => setStatusFilter(st.id)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.chipPillText,
                  statusFilter === st.id && styles.chipPillTextActive,
                ]}
              >
                {st.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* 4. Lista de Safras */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1b7d52" />
          <Text style={styles.loadingText}>Carregando ciclos agrícolas...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredSeasons}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, isDesktop && styles.listContentDesktop]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={["#10b981"]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBox}>
                <Calendar size={36} color="#94a3b8" />
              </View>
              <Text style={styles.emptyTitle}>Nenhuma safra encontrada</Text>
              <Text style={styles.emptySubtitle}>
                {search.length > 0
                  ? "Tente alterar os termos de busca para localizar a safra."
                  : "Toque em 'Nova' acima para cadastrar a primeira safra."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const badge = getStatusBadge(item.status, item.ativa);
            return (
              <View style={[styles.recordCard, isDesktop && styles.recordCardDesktop]}>
                {/* Header do Card */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardTitleGroup}>
                    <View style={styles.cardIconBox}>
                      <CalendarDays size={18} color="#10b981" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.nome}
                      </Text>
                      <Text style={styles.cardSubtitle}>
                        {item.fazenda_nome ? `Fazenda: ${item.fazenda_nome}` : "Abrangência Geral da Safra"}
                      </Text>
                    </View>
                  </View>

                  {/* Ações de Edição e Exclusão */}
                  <View style={styles.cardActionButtons}>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => handleOpenEdit(item)}
                      activeOpacity={0.7}
                    >
                      <Edit2 size={15} color="#3b82f6" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => handleOpenDelete(item)}
                      activeOpacity={0.7}
                    >
                      <Trash2 size={15} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Grid de Métricas */}
                <View style={styles.metricsGrid}>
                  <View style={styles.metricsCol}>
                    <Text style={styles.metricsColLabel}>INÍCIO</Text>
                    <Text style={styles.metricsColValue}>{formatDate(item.data_inicio)}</Text>
                  </View>
                  <View style={styles.metricsCol}>
                    <Text style={styles.metricsColLabel}>TÉRMINO</Text>
                    <Text style={styles.metricsColValue}>{formatDate(item.data_fim)}</Text>
                  </View>
                  <View style={styles.metricsCol}>
                    <Text style={styles.metricsColLabel}>SITUAÇÃO</Text>
                    <Text style={[styles.metricsColValue, item.ativa ? { color: "#059669" } : { color: "#64748b" }]}>
                      {badge.label}
                    </Text>
                  </View>
                </View>

                {/* Rodapé do Card */}
                <View style={styles.cardFooter}>
                  <View style={styles.footerInfoItem}>
                    <Clock size={13} color="#64748b" />
                    <Text style={styles.footerInfoText}>
                      Ciclo {item.nome}
                    </Text>
                  </View>
                  {item.fazenda_nome && (
                    <View style={styles.footerInfoItem}>
                      <Building2 size={13} color="#64748b" />
                      <Text style={styles.footerInfoText}>{item.fazenda_nome}</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* MODAL: Cadastro / Edição de Safra */}
      <Modal
        visible={isModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, isDesktop && styles.modalCardDesktop]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <View style={styles.modalIconBox}>
                  <Calendar size={20} color="#10b981" />
                </View>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingSeason ? "Editar Safra" : "Nova Safra"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingSeason ? "Altere o ciclo e datas planejadas" : "Defina um novo ano ou ciclo agrícola"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setIsModalOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {modalError && (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color="#ef4444" />
                <Text style={styles.errorBannerText}>{modalError}</Text>
              </View>
            )}

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              {/* Nome da Safra */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Nome do Ciclo / Safra *</Text>
                <TextInput
                  style={[styles.input, styles.inputUppercase]}
                  placeholder="Ex: SAFRA 2025/2026, VERÃO 2025"
                  placeholderTextColor="#94a3b8"
                  value={formNome}
                  onChangeText={(text) => setFormNome(text.toUpperCase())}
                  autoCapitalize="characters"
                />
                <Text style={styles.inputHelp}>Identificador do ciclo agrícola.</Text>
              </View>

              {/* Datas de Início e Término */}
              <View style={styles.rowTwoCols}>
                <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.inputLabel}>Data de Início *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor="#94a3b8"
                    value={formDataInicio}
                    onChangeText={setFormDataInicio}
                    maxLength={10}
                  />
                  <Text style={styles.inputHelp}>Formato: AAAA-MM-DD</Text>
                </View>

                <View style={[styles.inputGroup, { flex: 1, marginLeft: 8 }]}>
                  <Text style={styles.inputLabel}>Data de Término *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor="#94a3b8"
                    value={formDataFim}
                    onChangeText={setFormDataFim}
                    maxLength={10}
                  />
                  <Text style={styles.inputHelp}>Formato: AAAA-MM-DD</Text>
                </View>
              </View>

              {/* Status do Ciclo */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Status Operacional</Text>
                <View style={styles.pickerOptionsContainer}>
                  {[
                    { id: "PLANEJAMENTO", label: "Planejamento" },
                    { id: "EM_ANDAMENTO", label: "Em Andamento" },
                    { id: "ENCERRADA", label: "Encerrada" },
                  ].map((st) => (
                    <TouchableOpacity
                      key={st.id}
                      style={[
                        styles.pickerOptionPill,
                        formStatus === st.id && styles.pickerOptionPillActive,
                      ]}
                      onPress={() => setFormStatus(st.id as any)}
                    >
                      <Text
                        style={[
                          styles.pickerOptionPillText,
                          formStatus === st.id && styles.pickerOptionPillTextActive,
                        ]}
                      >
                        {st.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Switch de Ativa */}
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Safra Ativa</Text>
                  <Text style={styles.inputHelp}>Safras ativas aparecem disponíveis para novos planejamentos.</Text>
                </View>
                <Switch
                  value={formAtiva}
                  onValueChange={setFormAtiva}
                  trackColor={{ false: "#cbd5e1", true: "#bbf7d0" }}
                  thumbColor={formAtiva ? "#10b981" : "#f1f5f9"}
                />
              </View>

              {/* Vínculo de Fazenda (Opcional) */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Abrangência por Fazenda (Opcional)</Text>
                <View style={styles.pickerOptionsContainer}>
                  <TouchableOpacity
                    style={[
                      styles.pickerOptionPill,
                      !formFazendaId && styles.pickerOptionPillActive,
                    ]}
                    onPress={() => setFormFazendaId("")}
                  >
                    <Text
                      style={[
                        styles.pickerOptionPillText,
                        !formFazendaId && styles.pickerOptionPillTextActive,
                      ]}
                    >
                      Geral (Todas as Fazendas)
                    </Text>
                  </TouchableOpacity>
                  {farms.map((f) => (
                    <TouchableOpacity
                      key={f.id}
                      style={[
                        styles.pickerOptionPill,
                        formFazendaId === f.id && styles.pickerOptionPillActive,
                      ]}
                      onPress={() => setFormFazendaId(f.id)}
                    >
                      <Text
                        style={[
                          styles.pickerOptionPillText,
                          formFazendaId === f.id && styles.pickerOptionPillTextActive,
                        ]}
                      >
                        {f.nome}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setIsModalOpen(false)}
                disabled={isSubmitting}
              >
                <Text style={styles.modalCancelButtonText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitButton}
                onPress={handleSaveSeason}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitButtonText}>
                    {editingSeason ? "Salvar Alterações" : "Cadastrar Safra"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Confirmação de Exclusão */}
      <Modal
        visible={Boolean(seasonToDelete)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setSeasonToDelete(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.deleteModalCard, isDesktop && styles.modalCardDesktop]}>
            <View style={styles.deleteModalHeader}>
              <View style={styles.deleteIconBadge}>
                <Trash2 size={22} color="#ef4444" />
              </View>
              <Text style={styles.deleteModalTitle}>Confirmar Exclusão</Text>
              <Text style={styles.deleteModalSubtitle}>
                Deseja realmente remover a safra "{seasonToDelete?.nome}"?
              </Text>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setSeasonToDelete(null)}
                disabled={isDeleting}
              >
                <Text style={styles.modalCancelButtonText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteModalConfirmButton}
                onPress={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.deleteModalConfirmText}>Excluir</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  screenHeader: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  screenTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
  },
  screenTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginRight: 6,
  },
  screenIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    alignItems: "center",
    justifyContent: "center",
  },
  screenTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 1,
    fontWeight: "500",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  refreshButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#1b7d52",
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    flexShrink: 0,
  },
  createButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  searchBarContainer: {
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0f172a",
  },
  filterChipScroll: {
    maxHeight: 46,
  },
  filterChipContent: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 6,
  },
  chipPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  chipPillActive: {
    backgroundColor: "#1b7d52",
    borderColor: "#1b7d52",
  },
  chipPillText: {
    fontSize: 11,
    color: "#475569",
    fontWeight: "600",
  },
  chipPillTextActive: {
    color: "#ffffff",
    fontWeight: "700",
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: "#64748b",
    fontWeight: "500",
  },
  listContent: {
    padding: 12,
    paddingBottom: 24,
  },
  listContentDesktop: {
    maxWidth: 900,
    width: "100%",
    alignSelf: "center",
  },
  recordCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 14,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  recordCardDesktop: {
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  cardTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginRight: 8,
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 1,
  },
  cardActionButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  metricsGrid: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  metricsCol: {
    flex: 1,
  },
  metricsColLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  metricsColValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0f172a",
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  footerInfoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  footerInfoText: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "500",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    marginTop: 20,
  },
  emptyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    maxWidth: 280,
  },
  // Modais
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    width: "100%",
    maxWidth: 480,
    maxHeight: "85%",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalCardDesktop: {
    maxWidth: 520,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  modalTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#ecfdf5",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0f172a",
  },
  modalSubtitle: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  modalCloseButton: {
    padding: 4,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 8,
  },
  errorBannerText: {
    color: "#b91c1c",
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
  modalBody: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  rowTwoCols: {
    flexDirection: "row",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13,
    color: "#0f172a",
  },
  inputUppercase: {
    fontWeight: "600",
  },
  inputHelp: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 4,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
  },
  pickerOptionsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerOptionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  pickerOptionPillActive: {
    backgroundColor: "#ecfdf5",
    borderColor: "#10b981",
  },
  pickerOptionPillText: {
    fontSize: 12,
    color: "#475569",
    fontWeight: "600",
  },
  pickerOptionPillTextActive: {
    color: "#065f46",
    fontWeight: "700",
  },
  modalFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  modalCancelButton: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  modalCancelButtonText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
  },
  modalSubmitButton: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1b7d52",
  },
  modalSubmitButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  deleteModalCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    width: "100%",
    maxWidth: 400,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  deleteModalHeader: {
    padding: 24,
    alignItems: "center",
  },
  deleteIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#fee2e2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  deleteModalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 6,
  },
  deleteModalSubtitle: {
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 18,
  },
  deleteModalConfirmButton: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ef4444",
  },
  deleteModalConfirmText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
});
