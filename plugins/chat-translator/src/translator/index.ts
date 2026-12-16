import { t } from "../i18n";
import { getSettings } from "../settings";
import { translateWithGemini } from "./gemini";
import { translateWithGoogle } from "./google";
import { translateWithOpenAI } from "./openai";

export interface TranslationResult {
    translatedText: string;
    providerId: string;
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

export async function translateText(text: string): Promise<TranslationResult> {
    const settings = getSettings();
    const targetLang = settings.targetLang?.trim() || "th";
    const cacheKey = `${targetLang}::${text}`;

    const cached = translationCache.get(cacheKey);
    if (cached) {
        return cached;
    }

    const order = settings.providerOrder || ["google"];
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
                if (translationCache.size >= MAX_CACHE_ENTRIES) {
                    const firstKey = translationCache.keys().next().value;
                    if (firstKey) translationCache.delete(firstKey);
                }
                translationCache.set(cacheKey, result);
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
                if (custom.kind === "gemini") {
                    return translateWithGemini(
                        text,
                        targetLang,
                        {
                            enabled: true,
                            apiKey: custom.apiKey,
                            model: custom.model,
                        },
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
                providerName: custom.name || (custom.kind === "gemini" ? "Gemini" : "AI"),
            };

            if (translationCache.size >= MAX_CACHE_ENTRIES) {
                const firstKey = translationCache.keys().next().value;
                if (firstKey) translationCache.delete(firstKey);
            }
            translationCache.set(cacheKey, result);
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
