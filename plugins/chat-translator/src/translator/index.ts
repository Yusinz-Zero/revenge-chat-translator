import { storage } from "@vendetta/plugin";
import { t } from "../i18n";
import { getSettings } from "../settings";
import { translateBatchWithDeepL, translateWithDeepL } from "./deepl";
import { translateBatchWithGemini, translateWithGemini } from "./gemini";
import { translateWithGoogle } from "./google";
import { translateBatchWithOpenAI, translateWithOpenAI } from "./openai";

export type TranslationMode = "auto" | "manual";

export interface TranslationResult {
    translatedText: string;
    providerId: string;
    providerName: string;
}

export interface TranslatedMessageRecord {
    original: string;
    translated: string;
    formatted: string;
    providerName: string;
}

const MAX_CACHE_ENTRIES = 1000;
const MAX_MESSAGE_RECORDS = 600;
const REQUEST_TIMEOUT_MS = 18000;
const CACHE_SAVE_DEBOUNCE_MS = 800;

interface CompactCacheEntry {
    t: string;
    p: string;
    id: string;
}

const translationCache = new Map<string, TranslationResult>();
export const translatedMessages = new Map<string, TranslatedMessageRecord>();
let persistTimer: any = null;

export function loadPersistedCache(): void {
    try {
        const settings = getSettings();
        if (!settings.persistCache) return;

        const saved = storage.persistedCache;
        if (!saved || typeof saved !== "object") return;

        const entries = Object.entries(saved) as Array<[string, CompactCacheEntry]>;
        const start = Math.max(0, entries.length - MAX_CACHE_ENTRIES);
        for (let i = start; i < entries.length; i++) {
            const [key, val] = entries[i];
            if (val && typeof val.t === "string" && val.t.trim()) {
                translationCache.set(key, {
                    translatedText: val.t,
                    providerName: typeof val.p === "string" ? val.p : "Saved",
                    providerId: typeof val.id === "string" ? val.id : "cached",
                });
            }
        }
    } catch (err) {
        console.warn("[ChatTranslator] Failed to load persisted cache:", err);
    }
}

export function flushPersistedCache(): void {
    if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
    }
    try {
        const settings = getSettings();
        if (!settings.persistCache) return;

        const out: Record<string, CompactCacheEntry> = {};
        for (const [key, val] of translationCache.entries()) {
            out[key] = {
                t: val.translatedText,
                p: val.providerName,
                id: val.providerId,
            };
        }
        storage.persistedCache = out;
    } catch (err) {
        console.warn("[ChatTranslator] Failed to persist cache:", err);
    }
}

function schedulePersistCache(): void {
    const settings = getSettings();
    if (!settings.persistCache) return;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
        persistTimer = null;
        flushPersistedCache();
    }, CACHE_SAVE_DEBOUNCE_MS);
}

export function getCacheSize(): number {
    return translationCache.size;
}

export function getMessageKey(channelId: string, messageId: string): string {
    return `${channelId}:${messageId}`;
}

export function rememberTranslatedMessage(
    channelId: string,
    messageId: string,
    record: TranslatedMessageRecord
): void {
    const key = getMessageKey(channelId, messageId);
    if (translatedMessages.size >= MAX_MESSAGE_RECORDS && !translatedMessages.has(key)) {
        const firstKey = translatedMessages.keys().next().value;
        if (firstKey) translatedMessages.delete(firstKey);
    }
    translatedMessages.set(key, record);
}

export function forgetTranslatedMessage(channelId: string, messageId: string): void {
    translatedMessages.delete(getMessageKey(channelId, messageId));
}

export function clearTranslationCache(): void {
    translationCache.clear();
    if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
    }
    try {
        storage.persistedCache = {};
    } catch {
        // ignore storage errors
    }
}

function cacheSet(key: string, value: TranslationResult): void {
    if (translationCache.has(key)) {
        // Refresh LRU order
        translationCache.delete(key);
    } else if (translationCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = translationCache.keys().next().value;
        if (firstKey) translationCache.delete(firstKey);
    }
    translationCache.set(key, value);
    schedulePersistCache();
}

export function formatTranslatedContent(
    original: string,
    translated: string,
    providerName: string,
    showProviderLabel: boolean
): string {
    const italicLines = translated
        .split("\n")
        .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return "";
            const escaped = trimmed.replace(/\*/g, "\\*");
            return `*${escaped}*`;
        })
        .filter(Boolean)
        .join("\n");

    const uiLang = getSettings().uiLang;
    const suffix = showProviderLabel ? `\n-# ${t(uiLang, "translatedBy")} ${providerName}` : "";
    return `${original}\n${italicLines}${suffix}`;
}

export function isTranslatableText(content: string): boolean {
    if (!content || !content.trim()) return false;

    const stripped = content
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, "")
        .replace(/<[@#][!&]?\d+>/g, "")
        .replace(/```[\s\S]*?```/g, "")
        .replace(/[\s\d\p{P}\p{S}]+/gu, "")
        .trim();

    return stripped.length > 0;
}

export function isLikelyTargetLanguage(text: string, targetLang: string): boolean {
    const cleaned = text
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, "")
        .replace(/<[@#][!&]?\d+>/g, "")
        .trim();

    if (!cleaned) return true;

    const lang = targetLang.toLowerCase();
    const totalLetters = (cleaned.match(/\p{L}/gu) || []).length;
    if (totalLetters === 0) return true;

    let matchCount = 0;
    if (lang === "th") {
        matchCount = (cleaned.match(/[\u0E00-\u0E7F]/g) || []).length;
    } else if (lang === "ja") {
        matchCount = (cleaned.match(/[\u3040-\u30FF\u4E00-\u9FFF]/g) || []).length;
    } else if (lang === "ko") {
        matchCount = (cleaned.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g) || []).length;
    } else if (lang.startsWith("zh")) {
        matchCount = (cleaned.match(/[\u4E00-\u9FFF]/g) || []).length;
    } else if (lang === "en") {
        matchCount = (cleaned.match(/[a-zA-Z]/g) || []).length;
    } else {
        return false;
    }

    return matchCount / totalLetters >= 0.7;
}

async function runWithTimeout<T>(
    task: (signal?: AbortSignal) => Promise<T>,
    timeoutMs: number
): Promise<T> {
    if (typeof AbortController === "undefined") {
        return Promise.race([
            task(undefined),
            new Promise<T>((_, reject) =>
                setTimeout(() => reject(new Error("Translation timed out")), timeoutMs)
            ),
        ]);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await task(controller.signal);
    } finally {
        clearTimeout(timer);
    }
}

function getEffectiveOrder(mode: TranslationMode): string[] {
    const settings = getSettings();
    const order = settings.providerOrder || ["google"];
    if (mode === "auto" && settings.autoUseFreeOnly) {
        return order.filter((id) => id === "google");
    }
    return order;
}

export async function translateText(
    text: string,
    mode: TranslationMode = "manual",
    bypassCache = false
): Promise<TranslationResult> {
    const settings = getSettings();
    const targetLang = settings.targetLang?.trim() || "th";
    const cacheKey = `${targetLang}::${text}`;

    if (!bypassCache) {
        const cached = translationCache.get(cacheKey);
        if (cached) return cached;
    }

    const order = getEffectiveOrder(mode);
    const customList = settings.customProviders || [];
    const errors: string[] = [];
    let attempted = 0;

    for (const providerId of order) {
        if (providerId === "google") {
            if (!settings.googleEnabled) continue;
            attempted++;
            try {
                const translatedText = await runWithTimeout(
                    (signal) => translateWithGoogle(text, targetLang, signal),
                    REQUEST_TIMEOUT_MS
                );
                const result: TranslationResult = {
                    translatedText,
                    providerId: "google",
                    providerName: "Google Translate",
                };
                cacheSet(cacheKey, result);
                return result;
            } catch (err: any) {
                const reason = err?.message || String(err);
                console.warn("[ChatTranslator] Google Translate failed:", reason);
                errors.push(`Google: ${reason}`);
            }
            continue;
        }

        const custom = customList.find((p) => p.id === providerId);
        if (!custom || !custom.enabled || !custom.apiKey?.trim()) continue;

        attempted++;
        try {
            const translatedText = await runWithTimeout((signal) => {
                if (custom.kind === "deepl") {
                    return translateWithDeepL(text, targetLang, custom.apiKey, signal);
                }
                if (custom.kind === "gemini") {
                    return translateWithGemini(
                        text,
                        targetLang,
                        { enabled: true, apiKey: custom.apiKey, model: custom.model },
                        signal
                    );
                }
                return translateWithOpenAI(
                    text,
                    targetLang,
                    {
                        enabled: true,
                        baseUrl: custom.baseUrl || "https://api.openai.com/v1",
                        apiKey: custom.apiKey,
                        model: custom.model,
                    },
                    signal
                );
            }, REQUEST_TIMEOUT_MS);

            const result: TranslationResult = {
                translatedText,
                providerId: custom.id,
                providerName:
                    custom.name ||
                    (custom.kind === "deepl"
                        ? "DeepL"
                        : custom.kind === "gemini"
                          ? "Gemini"
                          : "AI"),
            };
            cacheSet(cacheKey, result);
            return result;
        } catch (err: any) {
            const reason = err?.message || String(err);
            console.warn(`[ChatTranslator] Provider "${custom.name}" failed:`, reason);
            errors.push(`${custom.name}: ${reason}`);
        }
    }

    if (attempted === 0) {
        throw new Error(t(settings.uiLang, "noEnabledProviders"));
    }

    throw new Error(`${t(settings.uiLang, "allProvidersFailed")} (${errors.join(" | ")})`);
}

/**
 * Translates a batch of texts in 1 request per provider whenever supported
 * (Microsoft native batch, Gemini/OpenAI JSON array batch) to prevent rate limits.
 */
export async function translateTextsBatch(
    texts: string[],
    mode: TranslationMode = "auto"
): Promise<Array<TranslationResult | null>> {
    if (texts.length === 0) return [];
    if (texts.length === 1) {
        try {
            return [await translateText(texts[0], mode)];
        } catch {
            return [null];
        }
    }

    const settings = getSettings();
    const targetLang = settings.targetLang?.trim() || "th";
    const cachePrefix = `${targetLang}::`;

    const results: Array<TranslationResult | null> = new Array(texts.length).fill(null);
    const missingIndices: number[] = [];
    const missingTexts: string[] = [];

    for (let i = 0; i < texts.length; i++) {
        const cached = translationCache.get(cachePrefix + texts[i]);
        if (cached) {
            results[i] = cached;
        } else {
            missingIndices.push(i);
            missingTexts.push(texts[i]);
        }
    }

    if (missingTexts.length === 0) return results;

    const order = getEffectiveOrder(mode);
    const customList = settings.customProviders || [];

    for (const providerId of order) {
        if (providerId === "google") {
            if (!settings.googleEnabled) continue;
            try {
                const translated = await Promise.all(
                    missingTexts.map((txt) =>
                        runWithTimeout(
                            (signal) => translateWithGoogle(txt, targetLang, signal),
                            REQUEST_TIMEOUT_MS
                        )
                    )
                );
                translated.forEach((tr, idx) => {
                    const res: TranslationResult = {
                        translatedText: tr,
                        providerId: "google",
                        providerName: "Google Translate",
                    };
                    const origIdx = missingIndices[idx];
                    results[origIdx] = res;
                    cacheSet(cachePrefix + missingTexts[idx], res);
                });
                return results;
            } catch (err: any) {
                console.warn("[ChatTranslator] Batch Google failed:", err?.message || err);
            }
            continue;
        }

        const custom = customList.find((p) => p.id === providerId);
        if (!custom || !custom.enabled || !custom.apiKey?.trim()) continue;

        try {
            const translated = await runWithTimeout((signal) => {
                if (custom.kind === "deepl") {
                    return translateBatchWithDeepL(missingTexts, targetLang, custom.apiKey, signal);
                }
                if (custom.kind === "gemini") {
                    return translateBatchWithGemini(
                        missingTexts,
                        targetLang,
                        { enabled: true, apiKey: custom.apiKey, model: custom.model },
                        signal
                    );
                }
                return translateBatchWithOpenAI(
                    missingTexts,
                    targetLang,
                    {
                        enabled: true,
                        baseUrl: custom.baseUrl || "https://api.openai.com/v1",
                        apiKey: custom.apiKey,
                        model: custom.model,
                    },
                    signal
                );
            }, REQUEST_TIMEOUT_MS + 7000);

            const providerName =
                custom.name ||
                (custom.kind === "deepl"
                    ? "DeepL"
                    : custom.kind === "gemini"
                      ? "Gemini"
                      : "AI");
            translated.forEach((tr, idx) => {
                if (!tr) return;
                const res: TranslationResult = {
                    translatedText: tr,
                    providerId: custom.id,
                    providerName,
                };
                const origIdx = missingIndices[idx];
                results[origIdx] = res;
                cacheSet(cachePrefix + missingTexts[idx], res);
            });
            return results;
        } catch (err: any) {
            console.warn(
                `[ChatTranslator] Batch provider "${custom.name}" failed, trying fallback:`,
                err?.message || err
            );
        }
    }

    return results;
}
