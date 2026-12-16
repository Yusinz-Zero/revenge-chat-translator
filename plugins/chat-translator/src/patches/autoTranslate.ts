import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { getSettings } from "../settings";
import { isLikelyTargetLanguage, isTranslatableText } from "../translator";
import { isMessageTranslated, translateMessageInPlace } from "./messageUpdater";

const UserStore = findByStoreName("UserStore");
const MessageStore = findByStoreName("MessageStore");

const MAX_INITIAL_TRANSLATE = 30;
const BATCH_CONCURRENCY = 4;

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

async function translateBatch(messages: any[], maxCount?: number): Promise<void> {
    let candidates = messages.filter((m) => shouldAutoTranslateMessage(m));
    if (maxCount && candidates.length > maxCount) {
        candidates = candidates.slice(0, maxCount);
    }

    if (candidates.length === 0) return;

    let cursor = 0;
    const workers = Array.from(
        { length: Math.min(BATCH_CONCURRENCY, candidates.length) },
        async () => {
            while (cursor < candidates.length) {
                const msg = candidates[cursor++];
                try {
                    await translateMessageInPlace(msg);
                } catch (err: any) {
                    console.warn(
                        "[ChatTranslator] Batch auto-translate failed:",
                        err?.message || err
                    );
                }
            }
        }
    );

    await Promise.all(workers);
}

function getStoreMessages(channelId: string): any[] {
    try {
        const raw = MessageStore?.getMessages?.(channelId);
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?._array)) return raw._array;
        if (typeof raw?.toArray === "function") return raw.toArray();
    } catch (err: any) {
        console.warn("[ChatTranslator] Failed to read MessageStore:", err?.message || err);
    }
    return [];
}

export function translateChannelHistory(channelId: string, maxCount = MAX_INITIAL_TRANSLATE): void {
    const settings = getSettings();
    if (!settings.enabled || !settings.autoTranslateEnabled) return;
    if (!settings.autoTranslateChannels.includes(channelId)) return;

    const list = getStoreMessages(channelId);
    if (list.length > 0) {
        // Store array is oldest -> newest, reverse so newest visible messages translate first
        translateBatch([...list].reverse(), maxCount);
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
        const rawMessages = Array.isArray(event?.messages) ? event.messages : [];
        const channelId = String(
            event?.channelId ||
                event?.channel_id ||
                rawMessages[0]?.channel_id ||
                ""
        );
        if (!channelId) return;

        const settings = getSettings();
        if (!settings.enabled || !settings.autoTranslateEnabled) return;
        if (!settings.autoTranslateChannels.includes(channelId)) return;

        const normalized = rawMessages.map((m: any) =>
            m?.channel_id ? m : { ...m, channel_id: channelId }
        );

        // Wait briefly for MessageStore to commit the newly fetched page, then translate all of them
        setTimeout(() => {
            if (normalized.length > 0) {
                translateBatch(normalized);
            } else {
                translateChannelHistory(channelId, 60);
            }
        }, 350);
    };

    const onChannelSelect = (event: any) => {
        const channelId = String(event?.channelId || event?.channel_id || "");
        if (!channelId) return;
        setTimeout(() => translateChannelHistory(channelId), 300);
    };

    FluxDispatcher.subscribe("MESSAGE_CREATE", onMessageCreate);
    FluxDispatcher.subscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
    FluxDispatcher.subscribe("LOAD_MESSAGES_AROUND_SUCCESS", onLoadMessagesSuccess);
    FluxDispatcher.subscribe("CHANNEL_SELECT", onChannelSelect);

    return () => {
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessageCreate);
        FluxDispatcher.unsubscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
        FluxDispatcher.unsubscribe("LOAD_MESSAGES_AROUND_SUCCESS", onLoadMessagesSuccess);
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onChannelSelect);
    };
}
