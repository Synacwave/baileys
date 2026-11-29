import type { proto } from '../../WAProto/index.js';

export type ViewOnceTextStrategy = 'inline' | 'lia' | 'viewOnceMessage' | 'viewOnceMessageV2' | 'image';
export interface ViewOnceTextAttempt { strategy: ViewOnceTextStrategy; ok: boolean; error?: string }
export interface ViewOnceTextOptions {
    quoted?: proto.IWebMessageInfo | { key: any; message: proto.IMessage };
    messageId?: string;
    ephemeralExpiration?: number;
    timestamp?: Date;
    /** 'auto' (default) tries inline, lia, viewOnceMessage, viewOnceMessageV2, then (if imageFallback) image. */
    strategy?: 'auto' | ViewOnceTextStrategy;
    /** Explicit ordered list; overrides `strategy` and never adds the image fallback on its own. */
    strategies?: ViewOnceTextStrategy[];
    /** Default true. Only used with 'auto'. */
    imageFallback?: boolean;
    /** Default true: encode/decode check before relaying. */
    verify?: boolean;
    relayOptions?: Record<string, any>;
    onAttempt?: (attempt: ViewOnceTextAttempt) => void;
    imageFallbackImage?: Buffer;
    imageFallbackMimetype?: string;
    mediaUploadTimeoutMs?: number;
}
export type ViewOnceTextResult = proto.IWebMessageInfo & { readonly viewOnceTextStrategy: ViewOnceTextStrategy; readonly viewOnceTextAttempts: ViewOnceTextAttempt[] };

export declare const VIEW_ONCE_TEXT_STRATEGIES: readonly ViewOnceTextStrategy[];
export declare const makeOnePixelPng: (rgb?: [number, number, number]) => Buffer;
export declare const buildViewOnceTextMessage: (strategy: 'inline' | 'viewOnceMessage' | 'viewOnceMessageV2', text: string) => proto.IMessage;
export declare const verifyViewOnceTextWire: (message: proto.IMessage, strategy: ViewOnceTextStrategy, text?: string) => { bytes: Buffer; decoded: proto.IMessage; flagOnWire: boolean };
export declare const probeViewOnceTextSupport: () => Record<string, { encodes: boolean; error?: string }>;
export declare const generateViewOnceTextMessage: (sock: any, jid: string, text: string, strategy: ViewOnceTextStrategy, options?: ViewOnceTextOptions) => Promise<proto.IWebMessageInfo>;
export declare const sendViewOnceTextWithSocket: (sock: any, jid: string, text: string, options?: ViewOnceTextOptions) => Promise<ViewOnceTextResult>;
