import {setRequestInterceptor} from '../api/client';
import {realtime} from '../api/realtime';
import {handlePreviewPublish, handlePreviewRequest} from './previewBackend';

/**
 * Wires the on-device preview backend into the API boundary. Called
 * once at startup when `CONFIG.PREVIEW_MODE` is on; with a real
 * backend configured this module is never imported.
 */
export function installPreviewBackend(): void {
  setRequestInterceptor(handlePreviewRequest);
  realtime.enableLocalMode(handlePreviewPublish);
  console.log('[preview] On-device preview backend installed — set EXPO_PUBLIC_API_URL to use a real backend.');
}
