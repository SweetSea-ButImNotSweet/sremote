import type { HOST_BRIDGE_KEY } from '@sremote/shared/public';

export interface SRemoteHostBridge {
  getCapabilities(): { host: string; version: string; logLevel: number };
  invoke(method: string, payload?: any, context?: Record<string, any>): Promise<any>;
  subscribe(event: string, handler: (data: any) => void, options?: any): () => void;
}

declare global {
  interface Window {
    [HOST_BRIDGE_KEY]?: SRemoteHostBridge;
  }
}

export {};
