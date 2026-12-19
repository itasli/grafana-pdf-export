// "Page ready" signal of the renderer (binding mode): it registers window.__grafanaImageRendererMessageChannel
// before loading the page, and if window.__grafanaRenderBindingSupported is true when it checks (after its 1 s
// prior-wait), it prints as soon as it is called, without its query, network and DOM waits. Otherwise (page loaded
// after the check), it stays in its usual mode: slower, same result.
declare global {
  interface Window {
    __grafanaImageRendererMessageChannel?: (msg: string) => void;
    __grafanaRenderBindingSupported?: boolean;
  }
}

export function enableReadySignal() {
  if (typeof window.__grafanaImageRendererMessageChannel === 'function') {
    window.__grafanaRenderBindingSupported = true;
  }
}

export function signalReady() {
  window.__grafanaImageRendererMessageChannel?.('ready');
}
