export interface JustificationRequiredField {
  campo: string;
  rotulo?: string;
  de: any;
  para: any;
}

export interface JustificationRequiredPayload {
  code?: string;
  detail?: string;
  tabela?: string;
  tabela_display?: string;
  campos_exigidos: JustificationRequiredField[];
}

export interface PendingJustificationRequest {
  payload: JustificationRequiredPayload;
  resolve: (justification: string | null) => void;
}

type Listener = (req: PendingJustificationRequest | null) => void;

let currentListener: Listener | null = null;
let pendingQueue: PendingJustificationRequest[] = [];
let activeRequest: PendingJustificationRequest | null = null;
let batchActive = false;
let batchCachedJustification: string | null = null;

export function startAuditJustificationBatch(): void {
  batchActive = true;
  batchCachedJustification = null;
}

export function endAuditJustificationBatch(): void {
  batchActive = false;
  batchCachedJustification = null;
}

export function getBatchAuditJustification(): string | null {
  return batchActive ? batchCachedJustification : null;
}

function dispatchNext() {
  if (!activeRequest && pendingQueue.length > 0) {
    activeRequest = pendingQueue.shift() || null;
  }
  currentListener?.(activeRequest);
}

export function subscribeJustificationRequests(listener: Listener): () => void {
  currentListener = listener;
  listener(activeRequest);
  return () => {
    if (currentListener === listener) {
      currentListener = null;
    }
  };
}

export function requestAuditJustification(
  payload: JustificationRequiredPayload
): Promise<string | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }
  if (batchActive && batchCachedJustification) {
    return Promise.resolve(batchCachedJustification);
  }
  return new Promise<string | null>((resolve) => {
    const wrappedResolve = (value: string | null) => {
      if (batchActive && value) {
        batchCachedJustification = value;
      }
      activeRequest = null;
      resolve(value);
      dispatchNext();
    };
    pendingQueue.push({ payload, resolve: wrappedResolve });
    dispatchNext();
  });
}

export function encodeJustificationHeader(text: string): string {
  const bytes = new TextEncoder().encode(text.trim());
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `b64:${btoa(binary)}`;
}
