import type { dom as InternalDom, events as InternalEvents } from './internal.js';

export declare const ADAPTER_CLAIM_SYM: unique symbol;
export declare const dom: typeof InternalDom;
export declare const bindDomMedia: typeof InternalEvents.bind;
export declare function claimAdapter(element: any, adapter?: any): void;
export declare function getAdapterClaim(element: any): { adapter: any } | null;
export declare function callNative(target: any, methodName: string, ...args: any[]): any;
export declare function getNativeProperty(target: any, property: string, defaultValue?: any): any;
export declare function setNativeProperty(target: any, property: string, value: any): boolean;
