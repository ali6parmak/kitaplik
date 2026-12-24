import type { LocalCore } from '../core/localApi';
import { LocalCore as LocalCoreClass } from '../core/localApi';
import { prepareTauriStorage } from '../core/tauriStorage';
import { browserPdfAdapter } from './localPdf';

let corePromise: Promise<LocalCore> | null = null;

export function getLocalBackend(): Promise<LocalCore> {
  if (!corePromise) {
    corePromise = (async () => {
      const { storage, assetUrl } = await prepareTauriStorage();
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
