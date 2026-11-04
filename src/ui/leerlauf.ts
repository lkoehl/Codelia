// requestIdleCallback fehlt vor allem in älteren Safari-Versionen. Die DOM-
// Typen führen es als immer vorhanden; für den echten Laufzeit-Fallback
// betrachten wir die beiden Methoden deshalb bewusst als optional.
export function leerlaufApi() {
  return window as unknown as {
    requestIdleCallback?: (
      callback: IdleRequestCallback,
      options?: IdleRequestOptions,
    ) => number;
    cancelIdleCallback?: (id: number) => void;
  };
}
