function mapDeepLTargetLang(lang: string): string {
    const lower = lang.trim().toLowerCase();
    if (lower === "en") return "EN-US";
    if (lower === "zh" || lower === "zh-cn") return "ZH-HANS";
    if (lower === "zh-tw" || lower === "zh-hk") return "ZH-HANT";
    if (lower === "pt") return "PT-BR";
    return lang.trim().toUpperCase();
}

export function isDeepLFreeKey(apiKey: string): boolean {
    return apiKey.trim().endsWith(":fx");
}

function getDeepLEndpoint(apiKey: string): string {
    return isDeepLFreeKey(apiKey)
        ? "https://api-free.deepl.com/v2/translate"
        : "https://api.deepl.com/v2/translate";
}

export async function translateBatchWithDeepL(
    texts: string[],
    targetLang: string,
    apiKey: string,
    signal?: AbortSignal
): Promise<string[]> {
    if (texts.length === 0) return [];

    const key = apiKey?.trim();
    if (!key) {
        throw new Error("DeepL Auth Key is not configured");
    }

    const url = getDeepLEndpoint(key);
    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `DeepL-Auth-Key ${key}`,
        },
        body: JSON.stringify({
            text: texts,
            target_lang: mapDeepLTargetLang(targetLang),
        }),
        signal,
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`DeepL HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    }

    const data = await res.json();
    const translations = data?.translations;
    if (!Array.isArray(translations) || translations.length !== texts.length) {
        throw new Error("DeepL returned invalid response");
    }

    return translations.map((item: any) => {
        const text = typeof item?.text === "string" ? item.text.trim() : "";
        if (!text) {
            throw new Error("DeepL returned empty translation");
        }
        return text;
    });
}

export async function translateWithDeepL(
    text: string,
    targetLang: string,
    apiKey: string,
    signal?: AbortSignal
): Promise<string> {
    const [result] = await translateBatchWithDeepL([text], targetLang, apiKey, signal);
    return result;
}
