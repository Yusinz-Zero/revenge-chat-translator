import type { OpenAIProviderConfig } from "../settings";

const LANG_NAMES: Record<string, string> = {
    th: "Thai",
    en: "English",
    ja: "Japanese",
    ko: "Korean",
    "zh-CN": "Simplified Chinese",
    "zh-TW": "Traditional Chinese",
};

export async function translateWithOpenAI(
    text: string,
    targetLang: string,
    config: OpenAIProviderConfig,
    signal?: AbortSignal
): Promise<string> {
    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
        throw new Error("OpenAI API key is not configured");
    }

    const baseUrl = (config.baseUrl?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
    const model = config.model?.trim() || "gpt-4o-mini";
    const langLabel = LANG_NAMES[targetLang]
        ? `${LANG_NAMES[targetLang]} (${targetLang})`
        : targetLang;

    const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content:
                        `You are a Discord chat translator. Translate the user's message into ${langLabel}. ` +
                        `Keep slang and tone natural, preserve Discord mentions (<@id>, <#id>), custom emojis, and URLs. ` +
                        `Output ONLY the translated text without quotes or explanations.`,
                },
                {
                    role: "user",
                    content: text,
                },
            ],
        }),
        signal,
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`OpenAI HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    }

    const data = await res.json();
    const translated = data?.choices?.[0]?.message?.content?.trim();

    if (!translated) {
        throw new Error("OpenAI returned empty text");
    }

    return translated;
}

function parseJsonStringArray(raw: string, expectedLength: number): string[] {
    let cleaned = raw.trim();
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
        cleaned = fenceMatch[1].trim();
    }
    const startIdx = cleaned.indexOf("[");
    const endIdx = cleaned.lastIndexOf("]");
    if (startIdx !== -1 && endIdx > startIdx) {
        cleaned = cleaned.slice(startIdx, endIdx + 1);
    }

    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed) || parsed.length !== expectedLength) {
        throw new Error(`Expected JSON array of length ${expectedLength}`);
    }
    return parsed.map((item) => String(item ?? "").trim());
}

export async function translateBatchWithOpenAI(
    texts: string[],
    targetLang: string,
    config: OpenAIProviderConfig,
    signal?: AbortSignal
): Promise<string[]> {
    if (texts.length === 0) return [];
    if (texts.length === 1) {
        return [await translateWithOpenAI(texts[0], targetLang, config, signal)];
    }

    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
        throw new Error("OpenAI API key is not configured");
    }

    const baseUrl = (config.baseUrl?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
    const model = config.model?.trim() || "gpt-4o-mini";
    const langLabel = LANG_NAMES[targetLang]
        ? `${LANG_NAMES[targetLang]} (${targetLang})`
        : targetLang;

    const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model,
            temperature: 0.2,
            messages: [
                {
                    role: "system",
                    content:
                        `You are a Discord chat translator. Translate each string in the user's JSON array into ${langLabel}. ` +
                        `Keep slang and tone natural, preserve Discord mentions (<@id>, <#id>), custom emojis, and URLs. ` +
                        `Return ONLY a valid JSON array of strings with the EXACT same length (${texts.length}) and order. No markdown or explanations.`,
                },
                {
                    role: "user",
                    content: JSON.stringify(texts),
                },
            ],
        }),
        signal,
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`OpenAI HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content?.trim();
    if (!rawText) {
        throw new Error("OpenAI returned empty text");
    }

    return parseJsonStringArray(rawText, texts.length);
}
