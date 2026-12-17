const EDGE_AUTH_URL = "https://edge.microsoft.com/translate/auth";
const EDGE_TRANSLATE_URL =
    "https://api-edge.cognitive.microsofttranslator.com/translate";

let cachedToken = "";
let tokenExpiresAt = 0;

function mapMicrosoftLang(lang: string): string {
    const lower = lang.trim().toLowerCase();
    if (lower === "zh-cn" || lower === "zh") return "zh-Hans";
    if (lower === "zh-tw" || lower === "zh-hk") return "zh-Hant";
    return lang.trim();
}

async function getEdgeAuthToken(forceRefresh = false, signal?: AbortSignal): Promise<string> {
    const now = Date.now();
    if (!forceRefresh && cachedToken && now < tokenExpiresAt) {
        return cachedToken;
    }

    const res = await fetch(EDGE_AUTH_URL, {
        method: "GET",
        signal,
    });

    if (!res.ok) {
        throw new Error(`Microsoft Auth HTTP ${res.status}`);
    }

    const token = (await res.text()).trim();
    if (!token) {
        throw new Error("Microsoft Auth returned empty token");
    }

    cachedToken = token;
    // Edge JWT tokens last ~10 minutes; refresh after 8 minutes
    tokenExpiresAt = now + 8 * 60 * 1000;
    return token;
}

export async function translateBatchWithMicrosoft(
    texts: string[],
    targetLang: string,
    signal?: AbortSignal
): Promise<string[]> {
    if (texts.length === 0) return [];

    const to = mapMicrosoftLang(targetLang);
    const url = `${EDGE_TRANSLATE_URL}?from=&to=${encodeURIComponent(to)}&api-version=3.0&includeSentenceLength=false`;
    const body = JSON.stringify(texts.map((text) => ({ Text: text })));

    const execute = async (forceRefresh: boolean) => {
        const token = await getEdgeAuthToken(forceRefresh, signal);
        return fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body,
            signal,
        });
    };

    let res = await execute(false);
    if (res.status === 401) {
        res = await execute(true);
    }

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(
            `Microsoft HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`
        );
    }

    const data = await res.json();
    if (!Array.isArray(data) || data.length !== texts.length) {
        throw new Error("Microsoft Translate returned invalid response");
    }

    return data.map((item: any) => {
        const translated = item?.translations?.[0]?.text;
        if (typeof translated !== "string" || !translated.trim()) {
            throw new Error("Microsoft Translate returned empty segment");
        }
        return translated.trim();
    });
}

export async function translateWithMicrosoft(
    text: string,
    targetLang: string,
    signal?: AbortSignal
): Promise<string> {
    const [result] = await translateBatchWithMicrosoft([text], targetLang, signal);
    return result;
}
