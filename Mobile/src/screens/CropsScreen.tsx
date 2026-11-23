import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Modal,
  ScrollView,
  useWindowDimensions,
  Alert,
} from "react-native";
import {
  Sprout,
  Search,
  X,
  Building2,
  Copy,
  Check,
  RefreshCw,
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
  Tag,
} from "lucide-react-native";
import { MobileCrop, MobileFarm } from "../types";
import { localDb } from "../database/sqlite";
import { mobileApi } from "../services/api";

export function CropsScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = screenWidth >= 768;

  const [crops, setCrops] = useState<MobileCrop[]>([]);
  const [farms, setFarms] = useState<MobileFarm[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCrop, setEditingCrop] = useState<MobileCrop | null>(null);
  const [formDescricao, setFormDescricao] = useState("");
  const [formIdPims, setFormIdPims] = useState("");
  const [formFazendaId, setFormFazendaId] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de Exclusão
  const [cropToDelete, setCropToDelete] = useState<MobileCrop | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async () => {
    try {
      // Tenta buscar via API e faz fallback para o banco local
      const [cData, fData] = await Promise.all([
        mobileApi.getCrops().catch(() => localDb.getCrops()),
        mobileApi.getFarms().catch(() => localDb.getFarms()),
      ]);
      setCrops(cData);
      setFarms(fData);
      await localDb.saveCrops(cData);
    } catch (err) {
      console.warn("Erro ao carregar culturas:", err);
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

  const handleCopy = (id: string) => {
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenCreate = () => {
    setEditingCrop(null);
    setFormDescricao("");
    setFormIdPims("");
    setFormFazendaId("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (crop: MobileCrop) => {
    setEditingCrop(crop);
    setFormDescricao(crop.descricao || "");
    setFormIdPims(crop.id_pims || "");
    setFormFazendaId(crop.fazenda || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenDelete = (crop: MobileCrop) => {
    setCropToDelete(crop);
  };

  const handleSaveCrop = async () => {
    setModalError(null);
    const cleanDesc = formDescricao.trim().toUpperCase();
    const cleanPims = formIdPims.trim();

    if (!cleanDesc) {
      setModalError("A descrição da cultura é obrigatória.");
      return;
    }
    if (cleanDesc.length < 2) {
      setModalError("A descrição da cultura deve ter pelo menos 2 caracteres.");
      return;
    }

    // Validação de duplicidade local
    const duplicada = crops.find(
      (c) =>
        c.descricao.trim().toUpperCase() === cleanDesc &&
        (!formFazendaId || c.fazenda === formFazendaId) &&
        (!editingCrop || c.id !== editingCrop.id)
    );
    if (duplicada) {
      setModalError(`A cultura "${cleanDesc}" já está cadastrada.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<MobileCrop> = {
        descricao: cleanDesc,
        id_pims: cleanPims || undefined,
        fazenda: formFazendaId || null,
      };

      if (editingCrop) {
        const updated = await mobileApi.updateCrop(editingCrop.id, payload).catch(() => ({
          ...editingCrop,
          ...payload,
          id: editingCrop.id,
        } as MobileCrop));
        setCrops((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        await localDb.saveLocalCrop(updated);
      } else {
        const created = await mobileApi.createCrop(payload).catch(() => ({
          id: `local-crop-${Date.now()}`,
          ...payload,
        } as MobileCrop));
        setCrops((prev) => [created, ...prev]);
        await localDb.saveLocalCrop(created);
      }

      setIsModalOpen(false);
    } catch (err: any) {
      setModalError(err?.message || "Não foi possível salvar a cultura. Verifique os dados.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!cropToDelete) return;
    setIsDeleting(true);
    try {
      await mobileApi.deleteCrop(cropToDelete.id).catch(() => {});
      await localDb.deleteLocalCrop(cropToDelete.id);
      setCrops((prev) => prev.filter((c) => c.id !== cropToDelete.id));
      setCropToDelete(null);
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Não foi possível excluir a cultura.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredCrops = crops.filter((c) => {
    const desc = c.descricao || "";
    const pims = c.id_pims || "";
    const farmNome = c.fazenda_nome || "";
    const term = search.toLowerCase();
    return (
      desc.toLowerCase().includes(term) ||
      pims.toLowerCase().includes(term) ||
      farmNome.toLowerCase().includes(term)
    );
  });

  const getCropColor = (name?: string) => {
    const upper = (name || "").toUpperCase();
    if (upper.includes("SOJA")) return { bg: "#ecfdf5", text: "#065f46", border: "#10b981", badge: "#059669" };
    if (upper.includes("MILHO")) return { bg: "#fffbeb", text: "#92400e", border: "#f59e0b", badge: "#d97706" };
    if (upper.includes("FEIJ")) return { bg: "#ecfeff", text: "#155e75", border: "#06b6d4", badge: "#0891b2" };
    if (upper.includes("ALGOD")) return { bg: "#faf5ff", text: "#6b21a8", border: "#a855f7", badge: "#9333ea" };
    if (upper.includes("SORGO")) return { bg: "#fff7ed", text: "#9a3412", border: "#f97316", badge: "#ea580c" };
    if (upper.includes("TRIGO")) return { bg: "#fefce8", text: "#854d0e", border: "#eab308", badge: "#ca8a04" };
    return { bg: "#eff6ff", text: "#1e40af", border: "#3b82f6", badge: "#2563eb" };
  };

  return (
    <View style={styles.container}>
      {/* 1. Header Padronizado e Responsivo */}
      <View style={styles.screenHeader}>
        <View style={styles.screenTitleRow}>
          <View style={styles.screenTitleGroup}>
            <View style={styles.screenIconBox}>
              <Sprout size={20} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.screenTitle} numberOfLines={1}>
                Gestão de Culturas
              </Text>
              <Text style={styles.screenSubtitle} numberOfLines={1}>
                {crops.length} cultura(s) agrícola(s) cadastrada(s)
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
              placeholder="Buscar cultura por nome ou ID PIMS..."
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={16} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* 3. Lista e Cards Padronizados */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1b7d52" />
          <Text style={styles.loadingText}>Carregando culturas...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredCrops}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, isDesktop && styles.listContentDesktop]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={["#10b981"]}
            />
          }
          renderItem={({ item }) => {
            const theme = getCropColor(item.descricao);
            const farmNome = item.fazenda_nome || (item.fazenda ? farms.find((f) => f.id === item.fazenda)?.nome : null) || "Catálogo Geral";

            return (
              <View style={[styles.recordCard, isDesktop && styles.recordCardDesktop]}>
                {/* Linha Superior: Ícone + Título + Ações */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardTitleGroup}>
                    <View style={[styles.cardIconBox, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                      <Sprout size={18} color={theme.text} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.descricao}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                        <Building2 size={12} color="#64748b" />
                        <Text style={styles.cardSubtitle} numberOfLines={1}>
                          {farmNome}
                        </Text>
                      </View>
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

                {/* Grade de Métricas Padronizada */}
                <View style={styles.metricsGrid}>
                  <View style={styles.metricCol}>
                    <Text style={styles.metricLabel}>CULTURA</Text>
                    <Text style={styles.metricValue} numberOfLines={1}>
                      {item.descricao}
                    </Text>
                  </View>
                  <View style={styles.metricCol}>
                    <Text style={styles.metricLabel}>CÓDIGO PIMS</Text>
                    <Text style={styles.metricValue} numberOfLines={1}>
                      {item.id_pims || "—"}
                    </Text>
                  </View>
                  <View style={styles.metricCol}>
                    <Text style={styles.metricLabel}>ESCOPO</Text>
                    <Text style={styles.metricValue} numberOfLines={1}>
                      {item.fazenda ? "Por Fazenda" : "Geral"}
                    </Text>
                  </View>
                </View>

                {/* Rodapé: ID do Sistema com botão de cópia */}
                <View style={styles.cardFooter}>
                  <View style={styles.idGroup}>
                    <Text style={styles.idLabel}>ID:</Text>
                    <Text style={styles.idValue} numberOfLines={1}>
                      {item.id.slice(0, 10)}...
                    </Text>
                    <TouchableOpacity
                      style={styles.copyBtn}
                      onPress={() => handleCopy(item.id)}
                      activeOpacity={0.7}
                    >
                      {copiedId === item.id ? (
                        <Check size={12} color="#10b981" />
                      ) : (
                        <Copy size={12} color="#64748b" />
                      )}
                      <Text style={styles.copyBtnText}>
                        {copiedId === item.id ? "Copiado!" : "Copiar"}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.statusPill, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                    <Text style={[styles.statusPillText, { color: theme.text }]}>Ativa</Text>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBox}>
                <Sprout size={32} color="#94a3b8" />
              </View>
              <Text style={styles.emptyTitle}>Nenhuma cultura cadastrada</Text>
              <Text style={styles.emptySubtitle}>
                {search
                  ? "Nenhum resultado corresponde ao termo pesquisado."
                  : "Toque no botão 'Nova' acima para adicionar a primeira cultura."}
              </Text>
            </View>
          }
        />
      )}

      {/* MODAL: Cadastro / Edição de Cultura */}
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
                  <Sprout size={20} color="#10b981" />
                </View>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingCrop ? "Editar Cultura" : "Nova Cultura"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingCrop ? "Altere as informações cadastrais" : "Cadastre uma nova variedade agrícola"}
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
              {/* Descrição da Cultura */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Descrição da Cultura *</Text>
                <TextInput
                  style={[styles.input, styles.inputUppercase]}
                  placeholder="Ex: SOJA SAFRINHA, MILHO GRÃO, FEIJÃO CARIOCA"
                  placeholderTextColor="#94a3b8"
                  value={formDescricao}
                  onChangeText={(text) => setFormDescricao(text.toUpperCase())}
                  autoCapitalize="characters"
                />
                <Text style={styles.inputHelp}>Convertido automaticamente para maiúsculo.</Text>
              </View>

              {/* ID PIMS */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Código PIMS (Opcional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: PIMS-SOJA-01"
                  placeholderTextColor="#94a3b8"
                  value={formIdPims}
                  onChangeText={setFormIdPims}
                  maxLength={50}
                />
                <Text style={styles.inputHelp}>Identificador para integração corporativa.</Text>
              </View>

              {/* Vinculação de Fazenda */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Vínculo de Fazenda (Opcional)</Text>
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
                      Catálogo Geral (Todas)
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
                <Text style={styles.inputHelp}>Deixe em 'Catálogo Geral' para disponibilizar em todas as fazendas.</Text>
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
                onPress={handleSaveCrop}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalSubmitButtonText}>
                    {editingCrop ? "Salvar Alterações" : "Cadastrar Cultura"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Confirmação de Exclusão */}
      <Modal
        visible={Boolean(cropToDelete)}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setCropToDelete(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.deleteModalCard, isDesktop && styles.modalCardDesktop]}>
            <View style={styles.deleteModalHeader}>
              <View style={styles.deleteIconBadge}>
                <Trash2 size={22} color="#ef4444" />
              </View>
              <Text style={styles.deleteModalTitle}>Confirmar Exclusão</Text>
              <Text style={styles.deleteModalSubtitle}>
                Deseja realmente remover a cultura "{cropToDelete?.descricao}"?
              </Text>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setCropToDelete(null)}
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
    borderWidth: 1,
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
  metricCol: {
    flex: 1,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748b",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  metricValue: {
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
  idGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  idLabel: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
  },
  idValue: {
    fontSize: 11,
    color: "#64748b",
    fontFamily: "monospace",
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    backgroundColor: "#f1f5f9",
    borderRadius: 4,
    marginLeft: 4,
  },
  copyBtnText: {
    fontSize: 10,
    color: "#475569",
    fontWeight: "600",
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "700",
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
