import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { getSettings } from "../settings";
import {
    forgetTranslatedMessage,
    formatTranslatedContent,
    getMessageKey,
    rememberTranslatedMessage,
    translatedMessages,
    translateText,
    translateTextsBatch,
    type TranslationMode,
} from "../translator";

const ChannelStore = findByStoreName("ChannelStore");
const inFlight = new Set<string>();
const BATCH_CHUNK_SIZE = 12;

function dispatchLocalMessageContent(
    channelId: string,
    messageId: string,
    newContent: string
): void {
    const guildId = ChannelStore?.getChannel?.(channelId)?.guild_id;

    FluxDispatcher.dispatch({
        type: "MESSAGE_UPDATE",
        message: {
            id: messageId,
            channel_id: channelId,
            guild_id: guildId,
            content: newContent,
        },
        log_edit: false,
        otherPluginBypass: true,
    });
}

function applyTranslationToMessage(
    channelId: string,
    messageId: string,
    originalContent: string,
    translatedText: string,
    providerName: string
): boolean {
    if (translatedText.trim().toLowerCase() === originalContent.trim().toLowerCase()) {
        return false;
    }

    const settings = getSettings();
    const formatted = formatTranslatedContent(
        originalContent,
        translatedText,
        providerName,
        settings.showProviderLabel
    );

    rememberTranslatedMessage(channelId, messageId, {
        original: originalContent,
        translated: translatedText,
        formatted,
        providerName,
    });

    dispatchLocalMessageContent(channelId, messageId, formatted);
    return true;
}

export async function translateMessageInPlace(
    message: any,
    mode: TranslationMode = "manual"
): Promise<boolean> {
    if (!message?.id || !message?.channel_id || !message?.content) {
        return false;
    }

    const channelId = String(message.channel_id);
    const messageId = String(message.id);
    const key = getMessageKey(channelId, messageId);

    if (inFlight.has(key)) return false;

    const existing = translatedMessages.get(key);
    const originalContent = existing ? existing.original : String(message.content);

    inFlight.add(key);
    try {
        const result = await translateText(originalContent, mode);
        return applyTranslationToMessage(
            channelId,
            messageId,
            originalContent,
            result.translatedText,
            result.providerName
        );
    } finally {
        inFlight.delete(key);
    }
}

export async function translateMessagesBatchInPlace(
    messages: any[],
    mode: TranslationMode = "auto"
): Promise<void> {
    const ready: Array<{ channelId: string; messageId: string; key: string; content: string }> = [];

    for (const msg of messages) {
        if (!msg?.id || !msg?.channel_id || !msg?.content) continue;
        const channelId = String(msg.channel_id);
        const messageId = String(msg.id);
        const key = getMessageKey(channelId, messageId);
        if (inFlight.has(key)) continue;
        ready.push({ channelId, messageId, key, content: String(msg.content) });
    }

    if (ready.length === 0) return;

    for (let i = 0; i < ready.length; i += BATCH_CHUNK_SIZE) {
        const chunk = ready.slice(i, i + BATCH_CHUNK_SIZE);
        for (const item of chunk) inFlight.add(item.key);

        try {
            const results = await translateTextsBatch(
                chunk.map((c) => c.content),
                mode
            );

            for (let j = 0; j < chunk.length; j++) {
                const res = results[j];
                if (!res) continue;
                applyTranslationToMessage(
                    chunk[j].channelId,
                    chunk[j].messageId,
                    chunk[j].content,
                    res.translatedText,
                    res.providerName
                );
            }
        } catch (err: any) {
            console.warn("[ChatTranslator] Batch translation failed:", err?.message || err);
        } finally {
            for (const item of chunk) inFlight.delete(item.key);
        }
    }
}

export function restoreOriginalMessage(message: any): boolean {
    if (!message?.id || !message?.channel_id) return false;

    const channelId = String(message.channel_id);
    const messageId = String(message.id);
    const key = getMessageKey(channelId, messageId);
    const record = translatedMessages.get(key);

    if (!record) return false;

    forgetTranslatedMessage(channelId, messageId);
    dispatchLocalMessageContent(channelId, messageId, record.original);
    return true;
}

export function isMessageTranslated(message: any): boolean {
    if (!message?.id || !message?.channel_id) return false;
    return translatedMessages.has(getMessageKey(String(message.channel_id), String(message.id)));
}

export function getTranslatedRecord(channelId: string, messageId: string) {
    return translatedMessages.get(getMessageKey(channelId, messageId));
}
