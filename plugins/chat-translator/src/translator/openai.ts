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
