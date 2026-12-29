import type { SRemoteActionResult } from '@sremote/shared/public';

export interface HostBridgeContext {
  targetId?: string | HTMLElement | null;
  passkey?: string | null;
  cmdId?: string | null;
}

export interface SRemoteNativeDriver {
  execute(action: string, payload?: any, ctx?: HostBridgeContext): Promise<SRemoteActionResult>;
  request(scope: 'instances' | 'lifecycle' | 'window', action: string, payload?: any, ctx?: HostBridgeContext): any;
  on(event: string, callback: (data: any) => void, key?: string | null): () => void;
  off(event: string, callback: (data: any) => void, key?: string | null): void;
  readonly isSremoteNative: boolean;
  readonly logLevel: number;
  destroy(): void;
}
