import type { dom as InternalDom, events as InternalEvents } from './internal.js';

export declare const ADAPTER_CLAIM_SYM: unique symbol;
export declare const dom: typeof InternalDom;
export declare const bindDomMedia: typeof InternalEvents.bind;
export declare function claimAdapter(el: any, adapterOrId?: any, adapter?: any): void;
export declare function getAdapterClaim(el: any): { adapter: any } | null;
export declare function callNative(target: any, methodName: string, ...args: any[]): any;
export declare function getNativeMediaProp(target: any, prop: string): any;
export declare const getNative: typeof getNativeMediaProp;
export declare function setNativeMediaProp(target: any, prop: string, value: any): boolean;
export declare const setNative: typeof setNativeMediaProp;
