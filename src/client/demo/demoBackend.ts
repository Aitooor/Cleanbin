import { handleDemoAuth } from './handleAuth';
import { handleDemoPasteById } from './handlePasteById';
import { handleDemoPastes } from './handlePastes';
import { handleDemoSettings } from './handleSettings';
import { handleDemoUsers } from './handleUsers';
import { resetDemoState } from './seed';
import { jsonResponse } from './state';

export { resetDemoState };

async function handleApiRequest(url: URL, method: string, init?: RequestInit): Promise<Response> {
  return (
    (await handleDemoSettings(url.pathname, method, init)) ??
    (await handleDemoAuth(url, method, init)) ??
    (await handleDemoPastes(url, method, init)) ??
    (await handleDemoPasteById(url, method, init)) ??
    (await handleDemoUsers(url.pathname, method, init)) ??
    jsonResponse({ message: `Demo endpoint not mocked: ${method} ${url.pathname}` }, 404)
  );
}

let installed = false;

export function installDemoMode(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  resetDemoState();

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const resolved = new URL(rawUrl, window.location.origin);
    if (resolved.origin === window.location.origin && resolved.pathname.startsWith('/api/')) {
      const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      return handleApiRequest(resolved, method, init);
    }
    return nativeFetch(input, init);
  };
}
