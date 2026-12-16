import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { getSettings } from "../settings";
import {
    formatTranslatedContent,
    getMessageKey,
    rememberTranslatedMessage,
    translatedMessages,
    translateText,
} from "../translator";

const ChannelStore = findByStoreName("ChannelStore");
const inFlight = new Set<string>();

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

export async function translateMessageInPlace(message: any): Promise<boolean> {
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
        const result = await translateText(originalContent);

        if (result.translatedText.trim().toLowerCase() === originalContent.trim().toLowerCase()) {
            return false;
        }

        const settings = getSettings();
        const formatted = formatTranslatedContent(
            originalContent,
            result.translatedText,
            result.providerName,
            settings.showProviderLabel
        );

        rememberTranslatedMessage(channelId, messageId, {
            original: originalContent,
            translated: result.translatedText,
            providerName: result.providerName,
        });

        dispatchLocalMessageContent(channelId, messageId, formatted);
        return true;
    } finally {
        inFlight.delete(key);
    }
}

export function restoreOriginalMessage(message: any): boolean {
    if (!message?.id || !message?.channel_id) return false;

    const channelId = String(message.channel_id);
    const messageId = String(message.id);
    const key = getMessageKey(channelId, messageId);
    const record = translatedMessages.get(key);

    if (!record) return false;

    translatedMessages.delete(key);
    dispatchLocalMessageContent(channelId, messageId, record.original);
    return true;
}

export function isMessageTranslated(message: any): boolean {
    if (!message?.id || !message?.channel_id) return false;
    return translatedMessages.has(getMessageKey(String(message.channel_id), String(message.id)));
}
