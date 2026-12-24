import type { LocalCore } from '../core/localApi';
import { LocalCore as LocalCoreClass } from '../core/localApi';
import { HttpStorage, httpAssetUrl } from '../core/httpStorage';
import { prepareTauriStorage } from '../core/tauriStorage';
import { browserPdfAdapter } from './localPdf';
import { isHttpLocalRuntime, isTauriRuntime } from './runtime';

let corePromise: Promise<LocalCore> | null = null;

export function getLocalBackend(): Promise<LocalCore> {
  if (!corePromise) {
    corePromise = (async () => {
      if (!isTauriRuntime() && !isHttpLocalRuntime()) {
        throw new Error('Local runtime is not active.');
      }
      const { storage, assetUrl } = isTauriRuntime()
        ? await prepareTauriStorage()
        : { storage: new HttpStorage(), assetUrl: httpAssetUrl };
      return LocalCoreClass.open({
        storage,
        assetUrl,
        pdf: browserPdfAdapter,
      });
    })().catch((error) => {
      corePromise = null;
      throw error;
    });
  }
  return corePromise;
}
