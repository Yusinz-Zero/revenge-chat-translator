import { storage } from "@vendetta/plugin";
import type { UILang } from "./i18n";

export type CustomProviderKind = "gemini" | "openai";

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

export interface CustomProvider {
    id: string;
    kind: CustomProviderKind;
    name: string;
    enabled: boolean;
    apiKey: string;
    model: string;
    baseUrl?: string;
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
    autoUseFreeOnly: boolean;
    autoTranslateChannels: string[];
    microsoftEnabled: boolean;
    googleEnabled: boolean;
    customProviders: CustomProvider[];
    providerOrder: string[];
}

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
    autoUseFreeOnly: false,
    autoTranslateChannels: [],
    microsoftEnabled: true,
    googleEnabled: true,
    customProviders: [],
    providerOrder: ["microsoft", "google"],
};

export function createProviderId(): string {
    return `prov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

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
    if (typeof storage.autoUseFreeOnly !== "boolean") {
        storage.autoUseFreeOnly = DEFAULT_SETTINGS.autoUseFreeOnly;
    }
    if (typeof storage.microsoftEnabled !== "boolean") {
        storage.microsoftEnabled = DEFAULT_SETTINGS.microsoftEnabled;
    }
    if (!Array.isArray(storage.autoTranslateChannels)) {
        storage.autoTranslateChannels = [];
    }

    // Migrate legacy v1 fixed providers object -> dynamic customProviders array
    if (!Array.isArray(storage.customProviders)) {
        const migrated: CustomProvider[] = [];
        const legacy = storage.providers;

        if (typeof storage.googleEnabled !== "boolean") {
            storage.googleEnabled =
                typeof legacy?.google?.enabled === "boolean" ? legacy.google.enabled : true;
        }

        if (legacy?.gemini?.apiKey?.trim()) {
            migrated.push({
                id: "gemini",
                kind: "gemini",
                name: "Gemini API",
                enabled: Boolean(legacy.gemini.enabled),
                apiKey: String(legacy.gemini.apiKey).trim(),
                model: String(legacy.gemini.model || "gemini-2.5-flash").trim(),
            });
        }

        if (legacy?.openai?.apiKey?.trim()) {
            const baseUrl = String(legacy.openai.baseUrl || "https://api.openai.com/v1").trim();
            migrated.push({
                id: "openai",
                kind: "openai",
                name: /openrouter/i.test(baseUrl)
                    ? "OpenRouter"
                    : /cerebras/i.test(baseUrl)
                      ? "Cerebras"
                      : "OpenAI / Other",
                enabled: Boolean(legacy.openai.enabled),
                baseUrl,
                apiKey: String(legacy.openai.apiKey).trim(),
                model: String(legacy.openai.model || "gpt-4o-mini").trim(),
            });
        }

        storage.customProviders = migrated;
    } else if (typeof storage.googleEnabled !== "boolean") {
        storage.googleEnabled = true;
    }

    // Sync providerOrder with ["microsoft", "google", ...customProviders.map(p => p.id)]
    const validIds = [
        "microsoft",
        "google",
        ...storage.customProviders.map((p: CustomProvider) => p.id),
    ];
    if (!Array.isArray(storage.providerOrder)) {
        storage.providerOrder = [...validIds];
    } else {
        const cleaned = storage.providerOrder.filter((id: any) => validIds.includes(id));
        for (const id of validIds) {
            if (!cleaned.includes(id)) cleaned.push(id);
        }
        const changed =
            cleaned.length !== storage.providerOrder.length ||
            cleaned.some((id: string, idx: number) => storage.providerOrder[idx] !== id);
        if (changed) {
            storage.providerOrder = cleaned;
        }
    }
}

export function getSettings(): TranslatorSettings {
    return storage as unknown as TranslatorSettings;
}
