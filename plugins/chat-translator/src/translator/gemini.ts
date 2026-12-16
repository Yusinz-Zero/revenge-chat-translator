import type { GeminiProviderConfig } from "../settings";

const LANG_NAMES: Record<string, string> = {
    th: "Thai",
    en: "English",
    ja: "Japanese",
    ko: "Korean",
    "zh-CN": "Simplified Chinese",
    "zh-TW": "Traditional Chinese",
};

export async function translateWithGemini(
    text: string,
    targetLang: string,
    config: GeminiProviderConfig,
    signal?: AbortSignal
): Promise<string> {
    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
        throw new Error("Gemini API key is not configured");
    }

    const rawModel = config.model?.trim() || "gemini-2.5-flash-lite";
    const model = rawModel.replace(/^models\//i, "");
    const langLabel = LANG_NAMES[targetLang]
        ? `${LANG_NAMES[targetLang]} (${targetLang})`
        : targetLang;

    const url =
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` +
        `?key=${encodeURIComponent(apiKey)}`;

    const prompt =
        `Translate the following Discord chat message into ${langLabel}. ` +
        `Keep the tone natural, preserve Discord mentions (<@id>, <#id>), custom emojis, and URLs. ` +
        `Output ONLY the translated text with no quotes, no markdown wrapper, and no explanation.\n\n` +
        text;

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.2,
            },
        }),
        signal,
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Gemini HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) {
        throw new Error("Gemini returned no candidates");
    }

    const translated = parts
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .join("")
        .trim();

    if (!translated) {
        throw new Error("Gemini returned empty text");
    }

    return translated;
}
