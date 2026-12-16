import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { getSettings } from "../settings";
import { isLikelyTargetLanguage, isTranslatableText } from "../translator";
import { isMessageTranslated, translateMessageInPlace } from "./messageUpdater";

const UserStore = findByStoreName("UserStore");
const MessageStore = findByStoreName("MessageStore");

const MAX_BATCH_TRANSLATE = 25;
const BATCH_CONCURRENCY = 3;

function shouldAutoTranslateMessage(message: any): boolean {
    const settings = getSettings();
    if (!settings.enabled || !settings.autoTranslateEnabled) return false;
    if (!message?.id || !message?.channel_id || !message?.content) return false;

    const channelId = String(message.channel_id);
    if (!settings.autoTranslateChannels.includes(channelId)) return false;

    if (settings.skipOwnMessages) {
        const currentUserId = UserStore?.getCurrentUser?.()?.id;
        if (currentUserId && String(message.author?.id) === String(currentUserId)) {
            return false;
        }
    }

    if (isMessageTranslated(message)) return false;

    const content = String(message.content);
    if (!isTranslatableText(content)) return false;

    if (settings.skipSameLanguage && isLikelyTargetLanguage(content, settings.targetLang || "th")) {
        return false;
    }

    return true;
}

async function translateBatch(messages: any[]): Promise<void> {
    const candidates = messages
        .filter((m) => shouldAutoTranslateMessage(m))
        .slice(-MAX_BATCH_TRANSLATE)
        .reverse(); // Translate newest visible messages first

    if (candidates.length === 0) return;

    let cursor = 0;
    const workers = Array.from({ length: Math.min(BATCH_CONCURRENCY, candidates.length) }, async () => {
        while (cursor < candidates.length) {
            const msg = candidates[cursor++];
            try {
                await translateMessageInPlace(msg);
            } catch (err: any) {
                console.warn("[ChatTranslator] Batch auto-translate failed:", err?.message || err);
            }
        }
    });

    await Promise.all(workers);
}

export function translateChannelHistory(channelId: string): void {
    const settings = getSettings();
    if (!settings.enabled || !settings.autoTranslateEnabled) return;
    if (!settings.autoTranslateChannels.includes(channelId)) return;

    try {
        const raw = MessageStore?.getMessages?.(channelId);
        const list = Array.isArray(raw)
            ? raw
            : Array.isArray(raw?._array)
              ? raw._array
              : typeof raw?.toArray === "function"
                ? raw.toArray()
                : [];

        if (list.length > 0) {
            translateBatch(list);
        }
    } catch (err: any) {
        console.warn("[ChatTranslator] Failed to read channel history:", err?.message || err);
    }
}

export function patchAutoTranslate(): () => void {
    const onMessageCreate = (event: any) => {
        if (event?.optimistic || event?.message?.state === "SENDING") return;
        const message = event?.message;
        if (!shouldAutoTranslateMessage(message)) return;

        translateMessageInPlace(message).catch((err) => {
            console.warn("[ChatTranslator] Auto-translate failed:", err?.message || err);
        });
    };

    const onLoadMessagesSuccess = (event: any) => {
        const channelId = event?.channelId ? String(event.channelId) : "";
        if (!channelId) return;

        const settings = getSettings();
        if (!settings.enabled || !settings.autoTranslateEnabled) return;
        if (!settings.autoTranslateChannels.includes(channelId)) return;

        const messages = Array.isArray(event?.messages) ? event.messages : [];
        if (messages.length > 0) {
            // Wait a tick for MessageStore to commit loaded messages before updating
            setTimeout(() => translateBatch(messages), 250);
        }
    };

    const onChannelSelect = (event: any) => {
        const channelId = event?.channelId ? String(event.channelId) : "";
        if (!channelId) return;
        setTimeout(() => translateChannelHistory(channelId), 300);
    };

    FluxDispatcher.subscribe("MESSAGE_CREATE", onMessageCreate);
    FluxDispatcher.subscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
    FluxDispatcher.subscribe("CHANNEL_SELECT", onChannelSelect);

    return () => {
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessageCreate);
        FluxDispatcher.unsubscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onChannelSelect);
    };
}
