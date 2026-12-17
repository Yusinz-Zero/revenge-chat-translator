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

export async function translateBatchWithGemini(
    texts: string[],
    targetLang: string,
    config: GeminiProviderConfig,
    signal?: AbortSignal
): Promise<string[]> {
    if (texts.length === 0) return [];
    if (texts.length === 1) {
        return [await translateWithGemini(texts[0], targetLang, config, signal)];
    }

    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
        throw new Error("Gemini API key is not configured");
    }

    const rawModel = config.model?.trim() || "gemini-2.5-flash";
    const model = rawModel.replace(/^models\//i, "");
    const langLabel = LANG_NAMES[targetLang]
        ? `${LANG_NAMES[targetLang]} (${targetLang})`
        : targetLang;

    const url =
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` +
        `?key=${encodeURIComponent(apiKey)}`;

    const prompt =
        `Translate each Discord chat message in the following JSON array into ${langLabel}. ` +
        `Keep the tone natural, preserve Discord mentions (<@id>, <#id>), custom emojis, and URLs. ` +
        `Return ONLY a valid JSON array of translated strings with the EXACT same length (${texts.length}) and order. No explanations.\n\n` +
        JSON.stringify(texts);

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 },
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

    const rawText = parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("");
    return parseJsonStringArray(rawText, texts.length);
}

export async function listGeminiModels(apiKey: string): Promise<string[]> {
    const trimmed = apiKey?.trim();
    if (!trimmed) {
        throw new Error("Please enter Gemini API Key first");
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, { method: "GET" });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];

    return models
        .filter(
            (m: any) =>
                Array.isArray(m?.supportedGenerationMethods) &&
                m.supportedGenerationMethods.includes("generateContent") &&
                typeof m?.name === "string" &&
                /gemini/i.test(m.name)
        )
        .map((m: any) => String(m.name).replace(/^models\//i, ""))
        .sort((a: string, b: string) => {
            const aFlash = /flash/i.test(a) ? 0 : 1;
            const bFlash = /flash/i.test(b) ? 0 : 1;
            if (aFlash !== bFlash) return aFlash - bFlash;
            return b.localeCompare(a);
        });
}
