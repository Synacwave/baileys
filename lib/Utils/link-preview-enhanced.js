import { prepareWAMessageMedia } from './messages.js';
import { getUrlInfo } from './link-preview.js';

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const INVITE_CODE_RE = /chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]+)/i;
const CHANNEL_CODE_RE = /(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i;

const pageMetaCache = new Map();
const inviteMetaCache = new Map();
const channelMetaCache = new Map();
const MAX_CACHE = 200;

function cacheSet(map, key, value) {
    if (map.size >= MAX_CACHE) {
        const first = map.keys().next().value;
        map.delete(first);
    }
    map.set(key, value);
}

export function detectFirstUrl(text) {
    if (typeof text !== 'string' || !text) return null;
    const match = text.match(URL_RE);
    return match ? match[0].replace(/[).,!?]+$/, '') : null;
}

export function classifyUrl(url) {
    if (!url) return 'unknown';
    if (/chat\.whatsapp\.com\//i.test(url)) return 'wa-invite';
    if (CHANNEL_CODE_RE.test(url)) return 'wa-channel';
    if (/(?:t\.me|telegram\.me|telegram\.dog)\//i.test(url)) return 'telegram';
    if (IMAGE_EXT_RE.test(String(url).split('?')[0])) return 'image';
    return 'website';
}

export function extractInviteCode(url) {
    const m = String(url || '').match(INVITE_CODE_RE);
    return m ? m[1] : null;
}

export function extractChannelCode(url) {
    const m = String(url || '').match(CHANNEL_CODE_RE);
    return m ? m[1] : null;
}

function decodeHtmlEntities(value) {
    if (value == null) return value;
    return String(value)
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
}

function isUsablePreview(preview) {
    if (!preview || typeof preview !== 'object' || preview === true) return false;
    return !!(
        preview.title ||
        preview.jpegThumbnail ||
        preview.highQualityThumbnail ||
        preview['matched-text'] ||
        preview.matchedText
    );
}

async function fetchText(url, timeout = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                Accept: 'text/html,application/xhtml+xml'
            },
            redirect: 'follow'
        });
        if (!res.ok) return null;
        return await res.text();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function metaFromHtml(html, baseUrl) {
    const empty = { title: null, description: null, imageUrl: null };
    if (!html) return empty;
    const pick = (re) => {
        const m = html.match(re);
        return m && m[1] ? decodeHtmlEntities(m[1].trim()) : null;
    };
    const title =
        pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
        pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
        pick(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i) ||
        pick(/<title[^>]*>([^<]+)<\/title>/i);
    const description =
        pick(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
        pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
        pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    let imageUrl =
        pick(/<meta[^>]+property=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i) ||
        pick(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
        pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
        pick(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        try {
            imageUrl = new URL(imageUrl, baseUrl).href;
        } catch {
            imageUrl = null;
        }
    }
    return { title: title || null, description: description || null, imageUrl: imageUrl || null };
}

export async function scrapePageMetadata(url) {
    if (!url || typeof url !== 'string') {
        return { title: null, description: null, imageUrl: null };
    }
    if (pageMetaCache.has(url)) return pageMetaCache.get(url);

    try {
        const { getLinkPreview } = await import('link-preview-js');
        let retries = 0;
        const info = await getLinkPreview(url, {
            timeout: 8000,
            followRedirects: 'follow',
            handleRedirects: (baseURL, forwardedURL) => {
                try {
                    const a = new URL(baseURL);
                    const b = new URL(forwardedURL);
                    if (retries >= 5) return false;
                    if (
                        b.hostname === a.hostname ||
                        b.hostname === `www.${a.hostname}` ||
                        `www.${b.hostname}` === a.hostname
                    ) {
                        retries += 1;
                        return true;
                    }
                } catch {
                    return false;
                }
                return false;
            }
        });
        if (info && 'title' in info && info.title) {
            const [image] = info.images || [];
            const resolved = {
                title: info.title || null,
                description: info.description || null,
                imageUrl: image ? decodeHtmlEntities(String(image)).trim() : null
            };
            cacheSet(pageMetaCache, url, resolved);
            return resolved;
        }
    } catch {
        // fall through
    }

    const html = await fetchText(url);
    const resolved = metaFromHtml(html, url);
    cacheSet(pageMetaCache, url, resolved);
    return resolved;
}

export async function resolveInviteGroupMetadata(sock, inviteUrl) {
    const code = extractInviteCode(inviteUrl);
    const empty = { title: null, description: null, imageUrl: null, groupJid: null, inviteCode: code };
    if (!code) return empty;
    if (inviteMetaCache.has(code)) return inviteMetaCache.get(code);

    let title = null;
    let description = null;
    let groupJid = null;
    let imageUrl = null;

    if (sock && typeof sock.groupGetInviteInfo === 'function') {
        try {
            const info = await sock.groupGetInviteInfo(code);
            groupJid = info?.id || null;
            title = info?.subject || null;
            const size = typeof info?.size === 'number' ? info.size : null;
            description = size != null ? `WhatsApp Group · ${size} members` : 'Join our WhatsApp group';
        } catch {
            // ignore
        }
    }

    if (groupJid && sock && typeof sock.profilePictureUrl === 'function') {
        for (const type of ['image', 'preview']) {
            try {
                const u = await sock.profilePictureUrl(groupJid, type);
                if (u) {
                    imageUrl = u;
                    break;
                }
            } catch {
                // ignore
            }
        }
    }

    if (!title || !imageUrl) {
        const scraped = await scrapePageMetadata(`https://chat.whatsapp.com/${code}`);
        title = title || scraped.title;
        description = description || scraped.description || 'Join our WhatsApp group';
        imageUrl = imageUrl || scraped.imageUrl;
    }

    const resolved = {
        title: title || 'WhatsApp Group',
        description: description || 'Join our WhatsApp group',
        imageUrl: imageUrl || null,
        groupJid,
        inviteCode: code
    };
    cacheSet(inviteMetaCache, code, resolved);
    return resolved;
}

export async function resolveChannelMetadata(sock, channelUrl) {
    const code = extractChannelCode(channelUrl);
    const empty = { title: null, description: null, imageUrl: null, channelId: null, inviteCode: code };
    if (!code) return empty;
    if (channelMetaCache.has(code)) return channelMetaCache.get(code);

    if (sock && typeof sock.newsletterMetadata === 'function') {
        try {
            const meta = await sock.newsletterMetadata('invite', code);
            if (meta) {
                const title = meta.name || meta.subject || meta.thread_metadata?.name?.text || meta.thread_metadata?.name || null;
                const description =
                    meta.description ||
                    meta.thread_metadata?.description?.text ||
                    meta.thread_metadata?.description ||
                    'WhatsApp Channel';
                const channelId = meta.id || meta.thread_metadata?.id || null;
                let imageUrl = null;
                if (channelId && typeof sock.profilePictureUrl === 'function') {
                    try {
                        imageUrl = await sock.profilePictureUrl(channelId, 'image');
                    } catch {
                        try {
                            imageUrl = await sock.profilePictureUrl(channelId, 'preview');
                        } catch {
                            imageUrl = null;
                        }
                    }
                }
                const resolved = {
                    title: title || 'WhatsApp Channel',
                    description,
                    imageUrl,
                    channelId,
                    inviteCode: code
                };
                cacheSet(channelMetaCache, code, resolved);
                return resolved;
            }
        } catch {
            // fall through
        }
    }

    const scraped = await scrapePageMetadata(`https://www.whatsapp.com/channel/${code}`);
    const resolved = {
        title: scraped.title || 'WhatsApp Channel',
        description: scraped.description || 'WhatsApp Channel',
        imageUrl: scraped.imageUrl || null,
        channelId: null,
        inviteCode: code
    };
    cacheSet(channelMetaCache, code, resolved);
    return resolved;
}

async function getHighQualityThumbnail(sock, imageUrl) {
    if (!sock?.waUploadToServer || !imageUrl) return undefined;
    try {
        const { imageMessage } = await prepareWAMessageMedia(
            { image: { url: imageUrl } },
            { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link' }
        );
        return imageMessage || undefined;
    } catch {
        return undefined;
    }
}

/**
 * Build a WhatsApp-compatible link preview object for a URL.
 */
export async function buildLinkPreview(sock, url, overrides = {}) {
    let title = overrides.title || null;
    let description = overrides.description || null;
    let imageSource = overrides.thumbnail || overrides.imageUrl || null;
    const kind = classifyUrl(url);

    if (kind === 'wa-invite' && (!title || !imageSource)) {
        const inviteMeta = await resolveInviteGroupMetadata(sock, url);
        title = title || inviteMeta.title;
        description = description || inviteMeta.description;
        imageSource = imageSource || inviteMeta.imageUrl;
    } else if (kind === 'wa-channel' && (!title || !imageSource)) {
        const channelMeta = await resolveChannelMetadata(sock, url);
        title = title || channelMeta.title;
        description = description || channelMeta.description;
        imageSource = imageSource || channelMeta.imageUrl;
    } else if (kind === 'image' && !imageSource) {
        title = title || url;
        description = description || '';
        imageSource = url;
    } else if (!title || !description || !imageSource) {
        const scraped = await scrapePageMetadata(url);
        title = title || scraped.title || url;
        description = description || scraped.description || '';
        imageSource = imageSource || scraped.imageUrl;
    }

    const result = {
        'matched-text': url,
        matchedText: url,
        title: title || url,
        description: description || '',
        previewType: 0,
        linkPreviewMetadata: {
            linkMediaDuration: 0,
            socialMediaPostType: 0
        }
    };

    if (typeof imageSource === 'string' && imageSource) {
        try {
            result.highQualityThumbnail = await getHighQualityThumbnail(sock, imageSource);
            if (result.highQualityThumbnail?.jpegThumbnail) {
                result.jpegThumbnail = Buffer.from(result.highQualityThumbnail.jpegThumbnail);
            }
        } catch {
            // ignore thumbnail failures
        }
    } else if (Buffer.isBuffer(imageSource)) {
        try {
            const { imageMessage } = await prepareWAMessageMedia(
                { image: imageSource },
                { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link' }
            );
            result.highQualityThumbnail = imageMessage;
            if (imageMessage?.jpegThumbnail) {
                result.jpegThumbnail = Buffer.from(imageMessage.jpegThumbnail);
            }
        } catch {
            // ignore
        }
    }

    return result;
}

/**
 * Prefer native getUrlInfo; for WA invite/channel use custom path first.
 */
export async function resolveLinkPreview(sock, textOrUrl, opts = {}) {
    const url =
        detectFirstUrl(textOrUrl) ||
        (typeof textOrUrl === 'string' && /^https?:\/\//i.test(textOrUrl) ? textOrUrl : null);
    if (!url) return undefined;

    const kind = classifyUrl(url);
    const preferCustomFirst = kind === 'wa-invite' || kind === 'wa-channel';

    if (opts.forceCustom || (preferCustomFirst && !opts.forceNative)) {
        try {
            const custom = await buildLinkPreview(sock, url, opts);
            if (isUsablePreview(custom)) return custom;
        } catch {
            // fall through
        }
    }

    if (!opts.forceCustom) {
        try {
            const native = await getUrlInfo(url, {
                thumbnailWidth: 1920,
                fetchOpts: { timeout: 10000 },
                uploadImage: sock?.waUploadToServer
            });
            if (isUsablePreview(native)) {
                if (!native['matched-text']) native['matched-text'] = url;
                if (!native.jpegThumbnail && preferCustomFirst) {
                    try {
                        const custom = await buildLinkPreview(sock, url, opts);
                        if (isUsablePreview(custom) && (custom.jpegThumbnail || custom.highQualityThumbnail)) {
                            return {
                                ...native,
                                jpegThumbnail: custom.jpegThumbnail || native.jpegThumbnail,
                                highQualityThumbnail: custom.highQualityThumbnail || native.highQualityThumbnail,
                                title: custom.title || native.title,
                                description: custom.description || native.description
                            };
                        }
                    } catch {
                        // ignore
                    }
                }
                return native;
            }
        } catch {
            // fall through
        }
    }

    if (!opts.forceNative) {
        try {
            const custom = await buildLinkPreview(sock, url, opts);
            if (isUsablePreview(custom)) return custom;
        } catch {
            // ignore
        }
    }

    return undefined;
}

/**
 * Expand linkPreview: true into a concrete preview object on content.
 */
export async function applyLinkPreviewOption(sock, content) {
    if (!content || typeof content !== 'object') return content;
    if (!Object.prototype.hasOwnProperty.call(content, 'linkPreview')) return content;

    const flag = content.linkPreview;
    if (flag === false || flag === null) return content;
    if (flag === true) {
        const text = typeof content.text === 'string' ? content.text : '';
        const preview = await resolveLinkPreview(sock, text);
        if (preview) return { ...content, linkPreview: preview };
        const { linkPreview: _drop, ...rest } = content;
        return rest;
    }
    if (typeof flag === 'object') {
        const url = detectFirstUrl(content.text || '') || flag['matched-text'] || flag.matchedText;
        if (url && !flag.highQualityThumbnail && !flag.jpegThumbnail && (flag.title || flag.description || flag.thumbnail)) {
            const built = await buildLinkPreview(sock, url, flag);
            return { ...content, linkPreview: { ...built, ...flag, 'matched-text': url } };
        }
    }
    return content;
}

/**
 * Send text with the best available link preview.
 */
export async function sendHighQualityPreview(sock, jid, text, options = {}) {
    if (typeof text !== 'string' || !text.trim()) {
        throw new Error('sendHighQualityPreview requires non-empty text');
    }
    const { title, description, thumbnail, forceCustom, forceNative, ...sendOptions } = options || {};
    const preview =
        (await resolveLinkPreview(sock, text, {
            title,
            description,
            thumbnail,
            forceCustom,
            forceNative
        })) || true;
    return sock.sendMessage(jid, { text, linkPreview: preview }, sendOptions);
}
