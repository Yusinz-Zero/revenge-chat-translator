import { storage } from "@vendetta/plugin";
import type { UILang } from "./i18n";

export type ProviderId = "google" | "gemini" | "openai";

export interface GoogleProviderConfig {
    enabled: boolean;
}

export interface GeminiProviderConfig {
    enabled: boolean;
    apiKey: string;
    model: string;
}

export interface OpenAIProviderConfig {
    enabled: boolean;
    baseUrl: string;
    apiKey: string;
    model: string;
}

export interface TranslatorSettings {
    uiLang: UILang;
    enabled: boolean;
    manualTranslateEnabled: boolean;
    autoTranslateEnabled: boolean;
    targetLang: string;
    showProviderLabel: boolean;
    skipOwnMessages: boolean;
    skipSameLanguage: boolean;
    autoTranslateChannels: string[];
    providerOrder: ProviderId[];
    providers: {
        google: GoogleProviderConfig;
        gemini: GeminiProviderConfig;
        openai: OpenAIProviderConfig;
    };
}

export const PROVIDER_META: Record<
    ProviderId,
    { name: string; shortName: string; description: string; requiresKey: boolean }
> = {
    google: {
        name: "Google Translate",
        shortName: "Google",
        description: "ตัวแปลพื้นฐาน ฟรี ไม่ต้องใส่ API Key",
        requiresKey: false,
    },
    gemini: {
        name: "Gemini API",
        shortName: "Gemini",
        description: "Google AI Studio แปลภาษาพูดและสแลงเป็นธรรมชาติ",
        requiresKey: true,
    },
    openai: {
        name: "OpenAI / GPT (Compatible)",
        shortName: "GPT/AI",
        description: "รองรับ OpenAI, Groq, OpenRouter, DeepSeek",
        requiresKey: true,
    },
};

export const COMMON_LANGUAGES: Array<{ code: string; label: string }> = [
    { code: "th", label: "ไทย (th)" },
    { code: "en", label: "English (en)" },
    { code: "ja", label: "日本語 (ja)" },
    { code: "ko", label: "한국어 (ko)" },
    { code: "zh-CN", label: "中文 (zh-CN)" },
];

export const DEFAULT_SETTINGS: TranslatorSettings = {
    uiLang: "en",
    enabled: true,
    manualTranslateEnabled: true,
    autoTranslateEnabled: true,
    targetLang: "th",
    showProviderLabel: false,
    skipOwnMessages: true,
    skipSameLanguage: true,
    autoTranslateChannels: [],
    providerOrder: ["google", "gemini", "openai"],
    providers: {
        google: {
            enabled: true,
        },
        gemini: {
            enabled: false,
            apiKey: "",
            model: "gemini-2.5-flash-lite",
        },
        openai: {
            enabled: false,
            baseUrl: "https://api.openai.com/v1",
            apiKey: "",
            model: "gpt-4o-mini",
        },
    },
};

export function initSettings(): void {
    if (storage.uiLang !== "en" && storage.uiLang !== "th") {
        storage.uiLang = DEFAULT_SETTINGS.uiLang;
    }
    if (typeof storage.enabled !== "boolean") storage.enabled = DEFAULT_SETTINGS.enabled;
    if (typeof storage.manualTranslateEnabled !== "boolean") {
        storage.manualTranslateEnabled = DEFAULT_SETTINGS.manualTranslateEnabled;
    }
    if (typeof storage.autoTranslateEnabled !== "boolean") {
        storage.autoTranslateEnabled = DEFAULT_SETTINGS.autoTranslateEnabled;
    }
    if (typeof storage.targetLang !== "string" || !storage.targetLang.trim()) {
        storage.targetLang = DEFAULT_SETTINGS.targetLang;
    }
    if (typeof storage.showProviderLabel !== "boolean") {
        storage.showProviderLabel = DEFAULT_SETTINGS.showProviderLabel;
    }
    if (typeof storage.skipOwnMessages !== "boolean") {
        storage.skipOwnMessages = DEFAULT_SETTINGS.skipOwnMessages;
    }
    if (typeof storage.skipSameLanguage !== "boolean") {
        storage.skipSameLanguage = DEFAULT_SETTINGS.skipSameLanguage;
    }
    if (!Array.isArray(storage.autoTranslateChannels)) {
        storage.autoTranslateChannels = [];
    }

    const validIds: ProviderId[] = ["google", "gemini", "openai"];
    if (!Array.isArray(storage.providerOrder)) {
        storage.providerOrder = [...DEFAULT_SETTINGS.providerOrder];
    } else {
        const cleaned = storage.providerOrder.filter((id: any): id is ProviderId =>
            validIds.includes(id)
        );
        for (const id of validIds) {
            if (!cleaned.includes(id)) cleaned.push(id);
        }
        const changed =
            cleaned.length !== storage.providerOrder.length ||
            cleaned.some((id: ProviderId, idx: number) => storage.providerOrder[idx] !== id);
        if (changed) {
            storage.providerOrder = cleaned;
        }
    }

    if (!storage.providers || typeof storage.providers !== "object") {
        storage.providers = {};
    }

    if (!storage.providers.google) {
        storage.providers.google = { ...DEFAULT_SETTINGS.providers.google };
    } else if (typeof storage.providers.google.enabled !== "boolean") {
        storage.providers.google.enabled = true;
    }

    if (!storage.providers.gemini) {
        storage.providers.gemini = { ...DEFAULT_SETTINGS.providers.gemini };
    } else {
        if (typeof storage.providers.gemini.enabled !== "boolean") {
            storage.providers.gemini.enabled = false;
        }
        if (typeof storage.providers.gemini.apiKey !== "string") {
            storage.providers.gemini.apiKey = "";
        }
        if (typeof storage.providers.gemini.model !== "string" || !storage.providers.gemini.model.trim()) {
            storage.providers.gemini.model = DEFAULT_SETTINGS.providers.gemini.model;
        }
    }

    if (!storage.providers.openai) {
        storage.providers.openai = { ...DEFAULT_SETTINGS.providers.openai };
    } else {
        if (typeof storage.providers.openai.enabled !== "boolean") {
            storage.providers.openai.enabled = false;
        }
        if (typeof storage.providers.openai.baseUrl !== "string" || !storage.providers.openai.baseUrl.trim()) {
            storage.providers.openai.baseUrl = DEFAULT_SETTINGS.providers.openai.baseUrl;
        }
        if (typeof storage.providers.openai.apiKey !== "string") {
            storage.providers.openai.apiKey = "";
        }
        if (typeof storage.providers.openai.model !== "string" || !storage.providers.openai.model.trim()) {
            storage.providers.openai.model = DEFAULT_SETTINGS.providers.openai.model;
        }
    }
}

export function getSettings(): TranslatorSettings {
    return storage as unknown as TranslatorSettings;
}
