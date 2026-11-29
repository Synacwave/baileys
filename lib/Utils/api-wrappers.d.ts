import type { proto } from '../../WAProto/index.js';

export type SendOptions = { quoted?: proto.IWebMessageInfo | { key: any; message: proto.IMessage }; messageId?: string; ephemeralExpiration?: number; relayOptions?: Record<string, any>; [k: string]: any };
export type SocialPlatform = 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'x';
export interface SocialProfile {
    username: string;
    platform?: SocialPlatform | string;
    fullName?: string;
    imageUrl?: string;
    /** required for platforms not in SOCIAL_PLATFORMS */
    url?: string;
    verified?: boolean;
    title?: string;
    subtitle?: string;
    resultText?: string;
    entityType?: string;
    responseId?: string;
}
export interface UnifiedResponseContent {
    sections?: any[];
    submessages?: any[];
    responseId?: string;
    contextInfo?: proto.IContextInfo;
    headerText?: string; contentText?: string; footerText?: string; disclaimerText?: string;
    code?: string; language?: string;
    table?: string[][]; title?: string; noHeading?: boolean;
    links?: { text: string; url: string; title?: string; displayName?: string; sources?: { displayName?: string; subtitle?: string; url?: string }[] }[];
    inlineImage?: string; imageText?: string; alignment?: number; tapLinkUrl?: string;
    items?: any[]; latex?: any[]; richResponse?: any[];
    [k: string]: any;
}
export interface NativeFlowButton { text?: string; id?: string; copy?: string; url?: string; call?: string; sections?: any[]; icon?: string; useWebview?: boolean; name?: string; buttonParamsJson?: string }
export interface NativeFlowContent { text?: string; caption?: string; footer?: string; title?: string; subtitle?: string; buttons: NativeFlowButton[]; offerText?: string; offerUrl?: string; offerCode?: string; offerExpiration?: number; optionText?: string; optionTitle?: string; audioFooter?: any; [k: string]: any }
export interface ListContent { text?: string; footer?: string; buttonText?: string; sections: { title?: string; rows: { id: string; title: string; description?: string }[] }[]; [k: string]: any }
export interface LatexExpression { latexExpression: string; url?: string; width?: number; height?: number; fontHeight?: number }

export declare const SOCIAL_PLATFORMS: Readonly<Record<SocialPlatform, { host: string; prefix: string; entityType: string }>>;
export declare const buildSocialProfileSections: (options: SocialProfile) => any[];
export declare const buildUnifiedSectionsMessage: (options: { sections: any[]; submessages?: any[]; responseId?: string; contextInfo?: proto.IContextInfo }) => proto.IMessage;
export declare const buildSocialProfileMessage: (options: SocialProfile) => proto.IMessage;
export declare const buildLatexSubmessage: (text: string | undefined, expressions: LatexExpression[]) => any;

export interface ApiWrapperMethods {
    sendUnifiedResponse(jid: string, content?: UnifiedResponseContent, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichMessage(jid: string, content?: UnifiedResponseContent, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichAIResponse(jid: string, richResponse: any[] | { richResponse: any[]; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichText(jid: string, text: string, extra?: Partial<UnifiedResponseContent>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendMarkdownQuote(jid: string, text: string, extra?: Partial<UnifiedResponseContent>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichImage(jid: string, imageUrl: string, extra?: { text?: string; alignment?: number; tapLinkUrl?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichLink(jid: string, link: UnifiedResponseContent['links'] extends (infer L)[] | undefined ? L | L[] : never, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendTable(jid: string, rows: (string | number)[][], extra?: { title?: string; noHeading?: boolean; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendCodeBlock(jid: string, code: string, extra?: { language?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendLatex(jid: string, text: string | undefined, expressions: LatexExpression[], options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendButtons(jid: string, text: string, buttons: { id: string; text: string }[], extra?: Record<string, any>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendNativeFlow(jid: string, content: NativeFlowContent, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendCopyButton(jid: string, text: string, copy: string, extra?: { label?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendRichTextCopy(jid: string, text: string, extra?: { copy?: string; label?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendQuoteCopy(jid: string, text: string, extra?: { copy?: string; label?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendList(jid: string, list: ListContent, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendCarousel(jid: string, cards: any[], extra?: { text?: string; footer?: string; [k: string]: any }, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendAlbumMessage(jid: string, items: ({ image: any; caption?: string } | { video: any; caption?: string })[], options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendVideoGridMessage(jid: string, videos: { video: any; caption?: string }[], options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendSocialProfile(jid: string, profile: SocialProfile, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendInstagramProfile(jid: string, profile: Omit<SocialProfile, 'platform'>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendFacebookProfile(jid: string, profile: Omit<SocialProfile, 'platform'>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendTikTokProfile(jid: string, profile: Omit<SocialProfile, 'platform'>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendYouTubeProfile(jid: string, profile: Omit<SocialProfile, 'platform'>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
    sendXProfile(jid: string, profile: Omit<SocialProfile, 'platform'>, options?: SendOptions): Promise<proto.IWebMessageInfo>;
}
export declare const createApiWrappers: (sock: any) => ApiWrapperMethods;
