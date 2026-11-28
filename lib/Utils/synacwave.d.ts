import type { proto } from '../../WAProto/index.js';
import type { ViewOnceTextOptions, ViewOnceTextResult } from './view-once-text.js';
import type { ApiWrapperMethods } from './api-wrappers.js';

export type MediaInput = Buffer | string | { url: string };

export interface ChatThemeOptions {
    /** Colour name from CHAT_THEME_COLORS, a preset key, or hex (RRGGBB / #RRGGBB / RRGGBBAA). */
    color?: string;
    /** Bubble scheme id (e.g. 'Emerald@Minimal') or a preset key (e.g. 'blue'). */
    scheme?: string;
    stockImageId?: string;
    clear?: boolean;
    wallpaper?: WallpaperMedia;
    dimLevel?: number;
    timestampMs?: number;
}
export interface WallpaperMedia {
    directPath: string;
    mediaKey: Uint8Array;
    fileEncSha256: Uint8Array;
    fileSha256: Uint8Array;
}
export interface ChatThemeResult { id: string; setting: proto.Message.IChatThemeSetting }
export interface SoundStickerInput {
    sticker: MediaInput;
    /** Ogg/Opus audio when mimetype contains "opus" */
    audio: MediaInput;
    mimetype?: string;
    seconds?: number;
    isAnimated?: boolean;
}
export interface MessageContext {
    id?: string | null;
    chat?: string | null;
    sender?: string | null;
    fromMe: boolean;
    isGroup: boolean;
    type?: string;
    text: string;
    mentions: string[];
    isReply: boolean;
    quoted: proto.IWebMessageInfo | { key: any; message: proto.IMessage } | null;
    quotedText: string;
    isMedia: boolean;
    isViewOnce: boolean;
    raw: proto.IWebMessageInfo;
}

export declare const MAX_REMOTE_MEDIA_BYTES: number;
export declare const CHAT_THEME_COLORS: Record<string, string>;
export declare const CHAT_BUBBLE_SCHEMES: Record<string, string>;
export declare const CHAT_THEME_PRESETS: Record<string, { scheme: string; bgLight: number; bgDark: number; doodleLight: number; doodleDark: number }>;
export declare const parseThemeColor: (input: string) => number | null;
export declare const buildChatThemeSetting: (opts?: ChatThemeOptions) => proto.Message.IChatThemeSetting;
export declare const verifyChatThemeEncoding: (setting: proto.Message.IChatThemeSetting) => { bytes: Uint8Array; decoded: proto.Message.IChatThemeSetting };
export declare const uploadChatWallpaper: (sock: any, image: Buffer, opts?: { logger?: any }) => Promise<WallpaperMedia>;
export declare const isAnimatedWebP: (buf: Buffer) => boolean;
export declare const isOggOpus: (buf: Buffer) => boolean;
export declare const verifySoundStickerWire: (message: proto.IMessage) => { bytes: Buffer; audioBytes: Buffer };
export declare const downloadRemoteMedia: (url: string, opts?: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number }) => Promise<Buffer>;
export declare const getMessageType: (msg: any) => string | undefined;
export declare const getMessageText: (msg: any) => string;
export declare const getMentions: (msg: any) => string[];
export declare const getQuotedMessage: (msg: any) => { key: any; message: proto.IMessage } | null;
export declare const isViewOnce: (msg: any) => boolean;
export declare const isMediaMessage: (msg: any) => boolean;
export declare const buildMessageContext: (msg: proto.IWebMessageInfo, selfJid?: string) => MessageContext;
export declare const META_AI_JIDS: string[];
export declare const isMetaAiParticipant: (p: any) => boolean;
export declare const formatMention: (jid: string) => string;

export interface SynacwaveSocketExtensions extends ApiWrapperMethods {
    sendViewOnceText(jid: string, text: string, options?: ViewOnceTextOptions): Promise<ViewOnceTextResult>;
    sendViewOnceTextMessage(jid: string, text: string, options?: ViewOnceTextOptions): Promise<ViewOnceTextResult>;
    sendVotext(jid: string, text: string, options?: ViewOnceTextOptions): Promise<ViewOnceTextResult>;
    /** `current` is the favorites list you already know; WhatsApp syncs it as one value. */
    addToFavorites(jids: string | string[], opts?: { current?: string[] }): Promise<void>;
    removeFromFavorites(jids: string | string[], opts?: { current?: string[] }): Promise<void>;
    sendSoundSticker(jid: string, input: SoundStickerInput, options?: { quoted?: proto.IWebMessageInfo; messageId?: string }): Promise<proto.IWebMessageInfo>;
    /** colour / scheme string, wallpaper Buffer or URL, null to clear, or an options object */
    setChatTheme(jid: string, value: string | Buffer | null | ChatThemeOptions): Promise<ChatThemeResult>;
    setChatThemeColor(jid: string, color: string): Promise<ChatThemeResult>;
    setChatBubbleScheme(jid: string, scheme: string): Promise<ChatThemeResult>;
    setChatWallpaper(jid: string, image: MediaInput): Promise<ChatThemeResult>;
    clearChatTheme(jid: string): Promise<ChatThemeResult>;
    getChatThemeDiagnostics(): { encoderOk: boolean; error: string | null; type: string | null; wallpaperMediaMapped: boolean; note: string };
    getMessageContext(msg: proto.IWebMessageInfo): Promise<MessageContext>;
    getQuotedMessage: typeof getQuotedMessage;
    getMessageText: typeof getMessageText;
    getMessageType: typeof getMessageType;
    getMentions: typeof getMentions;
    isViewOnce: typeof isViewOnce;
    getMediaBuffer(msg: proto.IWebMessageInfo, opts?: { maxBytes?: number }): Promise<Buffer>;
    getBotJid(): string | undefined;
    isFromBot(msg: proto.IWebMessageInfo): boolean;
    isGroupAdmin(groupJid: string, jid: string): Promise<boolean>;
    formatMention: typeof formatMention;
    reply(msg: proto.IWebMessageInfo, text: string, options?: any): Promise<any>;
    sendText(jid: string, text: string, options?: any): Promise<any>;
    sendReact(msg: proto.IWebMessageInfo, emoji: string): Promise<any>;
    sendImage(jid: string, image: MediaInput, caption?: string, options?: any): Promise<any>;
    sendVideo(jid: string, video: MediaInput, caption?: string, options?: any): Promise<any>;
    sendAudio(jid: string, audio: MediaInput, options?: { mimetype?: string; ptt?: boolean }): Promise<any>;
    sendSticker(jid: string, sticker: MediaInput, options?: any): Promise<any>;
    sendPremiumSticker(jid: string, sticker: MediaInput, options?: any): Promise<any>;
    hasMetaAI(groupJid: string): Promise<boolean>;
    addMetaAI(groupJid: string): Promise<{ ok: boolean; jid?: string; attempts: { jid: string; status?: string; error?: string }[] }>;
    removeMetaAI(groupJid: string): Promise<{ ok: boolean; jid?: string; attempts: { jid: string; status?: string; error?: string }[] }>;
}
export declare const extendSocket: <T extends object>(sock: T, config?: any) => T & SynacwaveSocketExtensions;
