export async function translateWithGoogle(
    text: string,
    targetLang: string,
    signal?: AbortSignal
): Promise<string> {
    const url =
        "https://translate.googleapis.com/translate_a/single" +
        `?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;

    const res = await fetch(url, {
        method: "GET",
        signal,
    });

    if (!res.ok) {
        throw new Error(`Google Translate HTTP ${res.status}`);
    }

    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error("Google Translate returned invalid response");
    }

    const translated = data[0]
        .map((segment: any) => (Array.isArray(segment) ? String(segment[0] ?? "") : ""))
        .join("")
        .trim();

    if (!translated) {
        throw new Error("Google Translate returned empty text");
    }

    return translated;
}
