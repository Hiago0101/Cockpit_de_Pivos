import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Leaf,
  AlertCircle,
  ArrowRight,
  Lock,
  X,
  Mail,
  Server,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { mobileApi, getApiUrl, setApiUrl } from "../services/api";

const AZURE_CLIENT_ID = "a09b13cd-3aa7-467f-8972-3deb74ce4d03";
const AZURE_TENANT_ID = "9252a619-b1c5-4386-8a85-db9248d55a49";
// URI oficial Microsoft já registrado no Azure AD para aplicativos móveis
const AZURE_REDIRECT_URI = "https://login.microsoftonline.com/common/oauth2/nativeclient";

// Script injetado na WebView para capturar redirecionamentos internos e hash imediatamente
const INJECTED_INTERCEPT_SCRIPT = `
  (function() {
    function checkUrl() {
      try {
        var h = window.location.href;
        if (h && (h.indexOf('access_token=') !== -1 || h.indexOf('error=') !== -1 || h.indexOf('error_description=') !== -1)) {
          window.ReactNativeWebView.postMessage(h);
        }
      } catch(e) {}
    }
    window.addEventListener('hashchange', checkUrl);
    window.addEventListener('popstate', checkUrl);
    setInterval(checkUrl, 250);
    checkUrl();
  })();
  true;
`;

interface LoginScreenProps {
  onLoginSuccess: (user: any) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  // Login Direto por E-mail Corporativo (Contingência de rede e homologação)
  const [directEmail, setDirectEmail] = useState("");
  const [showEmailLogin, setShowEmailLogin] = useState(false);

  // Configuração de IP / Servidor Local
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(getApiUrl());
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const [isTestingServer, setIsTestingServer] = useState(false);

  // Controle da WebView de Login Direto Microsoft 365
  const [showWebView, setShowWebView] = useState(false);
  const [webViewKey, setWebViewKey] = useState(1);
  const hasHandledAuthRef = useRef(false);

  useEffect(() => {
    setCustomServerUrl(getApiUrl());
  }, []);

  // URL de autorização da Microsoft idêntica à do navegador web (Entra ID)
  const authUrl =
    `https://login.microsoftonline.com/${AZURE_TENANT_ID}/oauth2/v2.0/authorize?` +
    new URLSearchParams({
      client_id: AZURE_CLIENT_ID,
      response_type: "token",
      redirect_uri: AZURE_REDIRECT_URI,
      scope: "openid profile email User.Read",
      response_mode: "fragment",
      prompt: "select_account",
    }).toString();

  const handleStartLogin = () => {
    hasHandledAuthRef.current = false;
    setErrorMessage(null);
    setErrorDetails(null);
    setWebViewKey((k) => k + 1);
    setShowWebView(true);
  };

  /**
   * Intercepta a URL retornada pela Microsoft ao concluir a autenticação com e-mail e senha
   */
  const handleInterceptUrl = (url: string): boolean => {
    if (!url || hasHandledAuthRef.current) return false;

    // 1. Detecta sucesso na autenticação pelo retorno do access_token (no fragmento '#' ou query '?')
    if (url.includes("access_token=")) {
      hasHandledAuthRef.current = true;
      let accessToken: string | null = null;
      let idToken: string | null = null;

      if (url.includes("#")) {
        const hashPart = url.substring(url.indexOf("#") + 1);
        const hashParams = new URLSearchParams(hashPart);
        accessToken = hashParams.get("access_token");
        idToken = hashParams.get("id_token");
      }

      if (!accessToken && url.includes("?")) {
        const queryPart = url.substring(url.indexOf("?") + 1).split("#")[0];
        const queryParams = new URLSearchParams(queryPart);
        accessToken = queryParams.get("access_token");
        idToken = queryParams.get("id_token");
      }

      if (accessToken) {
        setShowWebView(false);
        processSuccessfulLogin(accessToken, idToken || undefined);
        return false;
      }
    }

    // 2. Detecta se houve erro ou cancelamento na tela da Microsoft
    if (url.includes("error=") || url.includes("error_description=")) {
      hasHandledAuthRef.current = true;
      let errorDesc: string | null = null;

      if (url.includes("?")) {
        const queryPart = url.substring(url.indexOf("?") + 1).split("#")[0];
        const queryParams = new URLSearchParams(queryPart);
        errorDesc = queryParams.get("error_description");
      }
      if (!errorDesc && url.includes("#")) {
        const hashPart = url.substring(url.indexOf("#") + 1);
        const hashParams = new URLSearchParams(hashPart);
        errorDesc = hashParams.get("error_description");
      }

      setShowWebView(false);
      setErrorMessage("Autenticação cancelada ou recusada na Microsoft.");
      setErrorDetails(errorDesc ? decodeURIComponent(errorDesc.replace(/\+/g, " ")) : null);
      return false;
    }

    // Se chegou ao endpoint de redirect sem tokens ainda
    if (url.includes("nativeclient") || url.includes("localhost:5173") || url.includes("cockpit://")) {
      return false;
    }

    return true; // Permite a navegação normal pelas etapas da Microsoft (e-mail, senha, MFA)
  };

  /**
   * Envia o token oficial emitido pela Microsoft para o backend validar no Microsoft Graph
   */
  const processSuccessfulLogin = async (accessToken: string, idToken?: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    setErrorDetails(null);

    try {
      const data = await mobileApi.loginAzure({
        access_token: accessToken,
        id_token: idToken,
      });
      onLoginSuccess(data.user);
    } catch (err: any) {
      handleAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Login direto por e-mail corporativo (contingência e ambientes com proxy/firewall)
   */
  const handleEmailLogin = async () => {
    const cleanEmail = directEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage("Por favor, informe seu e-mail corporativo.");
      return;
    }
    if (!cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      setErrorMessage("Formato de e-mail corporativo inválido.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setErrorDetails(null);

    try {
      const data = await mobileApi.loginAzure({ email: cleanEmail });
      onLoginSuccess(data.user);
    } catch (err: any) {
      handleAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuthError = (err: any) => {
    const message = err?.message || "Erro ao validar sessão corporativa no servidor.";
    setErrorMessage(message);

    if (message.includes("não possui pré-cadastro") || message.includes("USER_NOT_REGISTERED")) {
      setErrorDetails(
        "O auto-cadastro é restrito no Grupo Farroupilha. Solicite ao administrador a liberação da sua conta."
      );
    } else if (message.includes("Active Directory") || message.includes("bloqueado")) {
      setErrorDetails(
        "Sua conta corporativa está bloqueada no Active Directory. Contate o TI corporativo."
      );
    } else if (message.includes("inacessível") || message.includes("conectar")) {
      setErrorDetails(
        "Verifique se o celular está na mesma rede Wi-Fi da fazenda/escritório e se o IP do servidor está correto."
      );
      setShowServerConfig(true);
    }
  };

  /**
   * Testa a conectividade com o backend Django
   */
  const handleTestServerConnection = async () => {
    setIsTestingServer(true);
    setServerStatus(null);
    try {
      await setApiUrl(customServerUrl);
      const health = await mobileApi.checkHealth();
      if (health?.status === "healthy" || health?.status === "ok") {
        setServerStatus("✓ Conexão OK! Servidor respondendo normalmente.");
      } else {
        setServerStatus("Aviso: Servidor respondeu, mas status diferente de healthy.");
      }
    } catch (e: any) {
      setServerStatus(`Falha: ${e.message || "Servidor inacessível no IP indicado"}`);
    } finally {
      setIsTestingServer(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        {/* Banner Visual Superior com Foto das Lavouras */}
        <View style={styles.bannerContainer}>
          <Image
            source={require("../../assets/login-fields.jpg")}
            style={styles.bannerImage}
            resizeMode="cover"
          />
          <View style={styles.bannerOverlay} />

          <View style={styles.bannerContent}>
            {/* Logo e Tag Institucional */}
            <View style={styles.brandRow}>
              <View style={styles.logoBadge}>
                <Leaf size={22} color="#ffffff" strokeWidth={2.5} />
              </View>
              <View>
                <Text style={styles.brandTag}>GRUPO FARROUPILHA</Text>
                <Text style={styles.brandSub}>Gestão Agronômica</Text>
              </View>
            </View>

            {/* Títulos do Topo */}
            <View style={styles.bannerTextContainer}>
              <Text style={styles.bannerEyebrow}>
                Planejamento · Irrigação · Operações
              </Text>
              <Text style={styles.bannerTitle}>Cockpit de Pivôs</Text>
            </View>
          </View>
        </View>

        {/* Card Principal */}
        <View style={styles.formCard}>
          {/* Seção Superior do Card */}
          <View style={styles.cardHeaderSection}>
            <Text style={styles.cardTitle}>Bem-vindo de volta</Text>
            <Text style={styles.cardSubtitle}>
              Autentique-se com sua conta corporativa Microsoft 365 para sincronizar pivôs e apontamentos.
            </Text>
          </View>

          {/* Seção Central de Ação */}
          <View style={styles.cardActionSection}>
            {/* Banner de Erro com feedback claro */}
            {errorMessage && (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color="#dc2626" style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                  {errorDetails && (
                    <Text style={styles.errorSubtext}>{errorDetails}</Text>
                  )}
                </View>
              </View>
            )}

            {/* Botão Oficial Microsoft 365 */}
            <TouchableOpacity
              style={[styles.msButton, isLoading && styles.buttonDisabled]}
              onPress={handleStartLogin}
              disabled={isLoading}
              activeOpacity={0.88}
            >
              {isLoading && !showEmailLogin ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#0f172a" size="small" />
                  <Text style={styles.loadingText}>Validando credencial 365...</Text>
                </View>
              ) : (
                <View style={styles.buttonContent}>
                  <View style={styles.msLogo}>
                    <View style={[styles.msDot, { backgroundColor: "#f25022" }]} />
                    <View style={[styles.msDot, { backgroundColor: "#7fba00" }]} />
                    <View style={[styles.msDot, { backgroundColor: "#00a4ef" }]} />
                    <View style={[styles.msDot, { backgroundColor: "#ffb900" }]} />
                  </View>
                  <Text style={styles.msButtonText}>Entrar com Microsoft 365</Text>
                  <ArrowRight size={18} color="#64748b" style={{ marginLeft: "auto" }} />
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.singleSignOnNote}>
              <Lock size={12} color="#64748b" />
              <Text style={styles.singleSignOnText}>
                Autenticação direta com seu e-mail e senha Microsoft
              </Text>
            </View>

            {/* Divisor Ou */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>ou contingência</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Alternativa: Login direto por e-mail corporativo */}
            {!showEmailLogin ? (
              <TouchableOpacity
                style={styles.alternateOptionBtn}
                onPress={() => setShowEmailLogin(true)}
              >
                <Mail size={16} color="#16a34a" />
                <Text style={styles.alternateOptionText}>
                  Entrar com e-mail corporativo pré-cadastrado
                </Text>
                <ChevronDown size={16} color="#16a34a" />
              </TouchableOpacity>
            ) : (
              <View style={styles.emailLoginBox}>
                <View style={styles.emailBoxHeader}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Mail size={16} color="#16a34a" />
                    <Text style={styles.emailBoxTitle}>E-mail Corporativo</Text>
                  </View>
                  <TouchableOpacity onPress={() => setShowEmailLogin(false)}>
                    <ChevronUp size={18} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.emailBoxDesc}>
                  Informe seu e-mail institucional (@grupofarroupilha.com) liberado no sistema:
                </Text>

                <View style={styles.emailInputWrapper}>
                  <Mail size={16} color="#94a3b8" style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.emailInput}
                    placeholder="ex: hiago.borges@grupofarroupilha.com"
                    placeholderTextColor="#94a3b8"
                    value={directEmail}
                    onChangeText={setDirectEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    autoCorrect={false}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.emailSubmitButton, isLoading && styles.buttonDisabled]}
                  onPress={handleEmailLogin}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.emailSubmitText}>Acessar Cockpit de Pivôs</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Alternar Configuração de Servidor / IP */}
            <TouchableOpacity
              style={styles.serverToggle}
              onPress={() => setShowServerConfig(!showServerConfig)}
            >
              <Server size={14} color="#64748b" />
              <Text style={styles.serverToggleText}>
                {showServerConfig ? "Ocultar configuração de rede" : "Configuração de rede e IP da API"}
              </Text>
              {showServerConfig ? (
                <ChevronUp size={14} color="#64748b" />
              ) : (
                <ChevronDown size={14} color="#64748b" />
              )}
            </TouchableOpacity>

            {/* Painel de Configuração de IP */}
            {showServerConfig && (
              <View style={styles.serverConfigBox}>
                <Text style={styles.serverConfigLabel}>
                  Endereço da API Django na rede local:
                </Text>
                <TextInput
                  style={styles.serverInput}
                  value={customServerUrl}
                  onChangeText={setCustomServerUrl}
                  placeholder="http://10.10.0.100:8000/api/v1"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <View style={styles.serverButtonsRow}>
                  <TouchableOpacity
                    style={styles.presetButton}
                    onPress={() => setCustomServerUrl("http://10.10.0.100:8000/api/v1")}
                  >
                    <Text style={styles.presetButtonText}>Wi-Fi (10.10.0.100)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetButton}
                    onPress={() => setCustomServerUrl("http://10.0.2.2:8000/api/v1")}
                  >
                    <Text style={styles.presetButtonText}>Emulador (10.0.2.2)</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.testServerButton, isTestingServer && styles.buttonDisabled]}
                  onPress={handleTestServerConnection}
                  disabled={isTestingServer}
                >
                  {isTestingServer ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <CheckCircle2 size={14} color="#ffffff" />
                      <Text style={styles.testServerButtonText}>Testar Conectividade</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {serverStatus && (
                  <Text
                    style={[
                      styles.serverStatusText,
                      serverStatus.startsWith("✓") ? styles.statusSuccess : styles.statusError,
                    ]}
                  >
                    {serverStatus}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Rodapé Institucional */}
          <View style={styles.cardFooterSection}>
            <View style={styles.footerDivider} />
            <Text style={styles.footerText}>
              Cockpit de Pivôs — Grupo Farroupilha
            </Text>
            <Text style={styles.footerSubtext}>
              Tecnologia da Informação & Operações Agrícolas
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Modal com WebView Oficial da Microsoft — E-mail, Senha e MFA */}
      <Modal
        visible={showWebView}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          hasHandledAuthRef.current = true;
          setShowWebView(false);
        }}
      >
        <SafeAreaView style={styles.webViewContainer}>
          {/* Barra Superior do Navegador */}
          <View style={styles.webViewHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.msLogoMini}>
                <View style={[styles.msDotMini, { backgroundColor: "#f25022" }]} />
                <View style={[styles.msDotMini, { backgroundColor: "#7fba00" }]} />
                <View style={[styles.msDotMini, { backgroundColor: "#00a4ef" }]} />
                <View style={[styles.msDotMini, { backgroundColor: "#ffb900" }]} />
              </View>
              <Text style={styles.webViewTitle}>Login Microsoft 365</Text>
            </View>

            <TouchableOpacity
              onPress={() => {
                hasHandledAuthRef.current = true;
                setShowWebView(false);
              }}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          {/* Navegador Integrado com a Página Oficial da Microsoft */}
          <WebView
            key={webViewKey}
            source={{ uri: authUrl }}
            onShouldStartLoadWithRequest={(request) => {
              return handleInterceptUrl(request.url);
            }}
            onNavigationStateChange={(navState) => {
              handleInterceptUrl(navState.url);
            }}
            onLoadProgress={({ nativeEvent }) => {
              handleInterceptUrl(nativeEvent.url);
            }}
            injectedJavaScriptBeforeContentLoaded={INJECTED_INTERCEPT_SCRIPT}
            injectedJavaScript={INJECTED_INTERCEPT_SCRIPT}
            onMessage={(event) => {
              handleInterceptUrl(event.nativeEvent.data);
            }}
            onError={(syntheticEvent) => {
              const { nativeEvent } = syntheticEvent;
              console.warn("WebView SSL/Network Error:", nativeEvent);
              hasHandledAuthRef.current = true;
              setShowWebView(false);
              setErrorMessage("Falha ao abrir a página de login da Microsoft.");
              if (
                nativeEvent.description?.toLowerCase().includes("ssl") ||
                nativeEvent.code === -3 ||
                nativeEvent.code === 3
              ) {
                setErrorDetails(
                  "A rede Wi-Fi corporativa (Proxy/Firewall) interceptou o certificado SSL da Microsoft. Utilize o login direto por e-mail corporativo abaixo."
                );
              } else {
                setErrorDetails(nativeEvent.description || "Erro de conexão ao portal da Microsoft.");
              }
              setShowEmailLogin(true);
            }}
            onHttpError={(syntheticEvent) => {
              const { nativeEvent } = syntheticEvent;
              if (nativeEvent.statusCode >= 400) {
                console.warn("WebView HTTP Error:", nativeEvent);
                hasHandledAuthRef.current = true;
                setShowWebView(false);
                setErrorMessage("Erro HTTP ao acessar portal Microsoft.");
                setErrorDetails(`Código HTTP: ${nativeEvent.statusCode}`);
                setShowEmailLogin(true);
              }
            }}
            userAgent={
              Platform.OS === "android"
                ? "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
                : undefined
            }
            startInLoadingState={true}
            renderLoading={() => (
              <View style={styles.loaderContainer}>
                <ActivityIndicator size="large" color="#16a34a" />
                <Text style={styles.loaderText}>Carregando Microsoft 365...</Text>
              </View>
            )}
            style={styles.webView}
            incognito={false}
          />
        </SafeAreaView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0d281e",
  },
  scrollContent: {
    flexGrow: 1,
    minHeight: "100%",
  },
  bannerContainer: {
    height: 250,
    width: "100%",
    position: "relative",
  },
  bannerImage: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  bannerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(13, 40, 30, 0.50)",
  },
  bannerContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: Platform.OS === "ios" ? 54 : 40,
    paddingBottom: 28,
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#16a34a",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  brandTag: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  brandSub: {
    color: "rgba(255, 255, 255, 0.82)",
    fontSize: 11,
    fontWeight: "500",
  },
  bannerTextContainer: {
    marginBottom: 4,
  },
  bannerEyebrow: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  bannerTitle: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  formCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -22,
    paddingHorizontal: 26,
    paddingTop: 32,
    paddingBottom: Platform.OS === "ios" ? 36 : 28,
    justifyContent: "space-between",
  },
  cardHeaderSection: {
    alignItems: "flex-start",
  },
  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 14,
  },
  securityBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#15803d",
    letterSpacing: 0.3,
  },
  cardTitle: {
    fontSize: 23,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    fontSize: 13,
    color: "#64748b",
    marginTop: 6,
    lineHeight: 19,
  },
  cardActionSection: {
    marginVertical: 24,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  errorText: {
    color: "#b91c1c",
    fontSize: 12,
    fontWeight: "700",
  },
  errorSubtext: {
    color: "#991b1b",
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  msButton: {
    height: 56,
    borderWidth: 1.5,
    borderColor: "#cbd5e1",
    borderRadius: 14,
    backgroundColor: "#ffffff",
    paddingHorizontal: 18,
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  msLogo: {
    width: 18,
    height: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 2,
  },
  msDot: {
    width: 8,
    height: 8,
    borderRadius: 1,
  },
  msButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    letterSpacing: -0.2,
  },
  singleSignOnNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
  },
  singleSignOnText: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "500",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 18,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#e2e8f0",
  },
  dividerText: {
    fontSize: 11,
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    fontWeight: "600",
  },
  alternateOptionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#f0fdf4",
    borderColor: "#bbf7d0",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  alternateOptionText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#15803d",
  },
  emailLoginBox: {
    backgroundColor: "#f8fafc",
    borderColor: "#e2e8f0",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  emailBoxHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  emailBoxTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  emailBoxDesc: {
    fontSize: 11.5,
    color: "#64748b",
    marginBottom: 12,
    lineHeight: 16,
  },
  emailInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
    marginBottom: 12,
  },
  emailInput: {
    flex: 1,
    fontSize: 13,
    color: "#0f172a",
    height: 46,
  },
  emailSubmitButton: {
    backgroundColor: "#16a34a",
    height: 44,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#16a34a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  emailSubmitText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "700",
  },
  serverToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 20,
    paddingVertical: 6,
  },
  serverToggleText: {
    fontSize: 11.5,
    color: "#64748b",
    fontWeight: "600",
  },
  serverConfigBox: {
    marginTop: 10,
    padding: 14,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  serverConfigLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  serverInput: {
    height: 40,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12,
    color: "#0f172a",
    backgroundColor: "#ffffff",
    marginBottom: 8,
  },
  serverButtonsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  presetButton: {
    flex: 1,
    backgroundColor: "#e2e8f0",
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: "center",
  },
  presetButtonText: {
    fontSize: 11,
    color: "#334155",
    fontWeight: "600",
  },
  testServerButton: {
    backgroundColor: "#334155",
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  testServerButtonText: {
    fontSize: 11.5,
    color: "#ffffff",
    fontWeight: "700",
  },
  serverStatusText: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 8,
    textAlign: "center",
  },
  statusSuccess: {
    color: "#16a34a",
  },
  statusError: {
    color: "#dc2626",
  },
  cardFooterSection: {
    alignItems: "center",
    paddingTop: 10,
  },
  footerDivider: {
    width: 40,
    height: 2,
    backgroundColor: "#e2e8f0",
    borderRadius: 1,
    marginBottom: 12,
  },
  footerText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  footerSubtext: {
    fontSize: 10,
    color: "#94a3b8",
    marginTop: 2,
  },
  // Estilos da WebView Oficial Microsoft
  webViewContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  webViewHeader: {
    height: 52,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#ffffff",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  msLogoMini: {
    width: 14,
    height: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 1.5,
  },
  msDotMini: {
    width: 6,
    height: 6,
  },
  webViewTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
  },
  webView: {
    flex: 1,
  },
  loaderContainer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  loaderText: {
    fontSize: 13,
    color: "#64748b",
    fontWeight: "600",
  },
});
