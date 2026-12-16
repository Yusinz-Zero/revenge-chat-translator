import { getSettings, PROVIDER_META, type ProviderId } from "../settings";
import { t } from "../i18n";
import { translateWithGoogle } from "./google";
import { translateWithGemini } from "./gemini";
import { translateWithOpenAI } from "./openai";

export interface TranslationResult {
    translatedText: string;
    providerId: ProviderId;
    providerName: string;
}

export interface TranslatedMessageRecord {
    original: string;
    translated: string;
    providerName: string;
}

const MAX_CACHE_ENTRIES = 400;
const MAX_MESSAGE_RECORDS = 500;
const REQUEST_TIMEOUT_MS = 15000;

const translationCache = new Map<string, TranslationResult>();
export const translatedMessages = new Map<string, TranslatedMessageRecord>();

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

export function clearTranslationCache(): void {
    translationCache.clear();
}

/**
 * Formats original text + italicized translation on the next line.
 */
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

/**
 * Checks whether a message has meaningful translatable text
 * (ignores pure URLs, mentions, custom emojis, numbers/punctuation).
 */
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

/**
 * Lightweight heuristic to skip auto-translating messages already written
 * predominantly in the target language.
 */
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

/**
 * Translates text by trying enabled providers in the user's configured priority order.
 * If provider #1 fails, automatically falls back to provider #2, then #3, etc.
 */
export async function translateText(text: string): Promise<TranslationResult> {
    const settings = getSettings();
    const targetLang = settings.targetLang?.trim() || "th";
    const cacheKey = `${targetLang}::${text}`;

    const cached = translationCache.get(cacheKey);
    if (cached) {
        return cached;
    }

    const order = settings.providerOrder || ["google", "gemini", "openai"];
    const errors: string[] = [];
    let attempted = 0;

    for (const providerId of order) {
        const providerCfg = settings.providers?.[providerId];
        if (!providerCfg?.enabled) continue;

        if (providerId === "gemini" && !settings.providers.gemini.apiKey?.trim()) {
            errors.push("Gemini: ยังไม่ได้ใส่ API Key");
            continue;
        }
        if (providerId === "openai" && !settings.providers.openai.apiKey?.trim()) {
            errors.push("OpenAI: ยังไม่ได้ใส่ API Key");
            continue;
        }

        attempted++;
        try {
            const translatedText = await runWithTimeout((signal) => {
                if (providerId === "google") {
                    return translateWithGoogle(text, targetLang, signal);
                }
                if (providerId === "gemini") {
                    return translateWithGemini(text, targetLang, settings.providers.gemini, signal);
                }
                return translateWithOpenAI(text, targetLang, settings.providers.openai, signal);
            }, REQUEST_TIMEOUT_MS);

            const result: TranslationResult = {
                translatedText,
                providerId,
                providerName: PROVIDER_META[providerId].name,
            };

            if (translationCache.size >= MAX_CACHE_ENTRIES) {
                const firstKey = translationCache.keys().next().value;
                if (firstKey) translationCache.delete(firstKey);
            }
            translationCache.set(cacheKey, result);

            return result;
        } catch (err: any) {
            const reason = err?.message || String(err);
            console.warn(`[ChatTranslator] Provider "${providerId}" failed, trying fallback:`, reason);
            errors.push(`${PROVIDER_META[providerId].shortName}: ${reason}`);
        }
    }

    if (attempted === 0) {
        throw new Error("ไม่มีตัวแปลที่เปิดใช้งานและพร้อมใช้ (กรุณาตรวจสอบหน้าตั้งค่าปลั๊กอิน)");
    }

    throw new Error(`แปลไม่สำเร็จทุกตัวแปล (${errors.join(" | ")})`);
}
