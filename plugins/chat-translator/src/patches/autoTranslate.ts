import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { getSettings } from "../settings";
import {
    forgetTranslatedMessage,
    isLikelyTargetLanguage,
    isTranslatableText,
} from "../translator";
import {
    getTranslatedRecord,
    isMessageTranslated,
    translateMessageInPlace,
    translateMessagesBatchInPlace,
} from "./messageUpdater";

const UserStore = findByStoreName("UserStore");
const MessageStore = findByStoreName("MessageStore");

const MAX_INITIAL_TRANSLATE = 30;

function shouldAutoTranslateMessage(message: any, ignoreAlreadyTranslated = false): boolean {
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

    if (!ignoreAlreadyTranslated && isMessageTranslated(message)) return false;

    const content = String(message.content);
    if (!isTranslatableText(content)) return false;

    if (settings.skipSameLanguage && isLikelyTargetLanguage(content, settings.targetLang || "th")) {
        return false;
    }

    return true;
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
    if (list.length === 0) return;

    // Store array is oldest -> newest; reverse so newest visible messages translate first
    const candidates = [...list]
        .reverse()
        .filter((m) => shouldAutoTranslateMessage(m))
        .slice(0, maxCount);

    if (candidates.length > 0) {
        translateMessagesBatchInPlace(candidates, "auto");
    }
}

export function patchAutoTranslate(): () => void {
    const onMessageCreate = (event: any) => {
        if (event?.optimistic || event?.message?.state === "SENDING") return;
        const message = event?.message;
        if (!shouldAutoTranslateMessage(message)) return;

        translateMessageInPlace(message, "auto").catch((err) => {
            console.warn("[ChatTranslator] Auto-translate failed:", err?.message || err);
        });
    };

    const onMessageUpdate = (event: any) => {
        // Ignore our own local MESSAGE_UPDATE dispatches
        if (event?.otherPluginBypass) return;

        const message = event?.message;
        if (!message?.id || !message?.channel_id || typeof message?.content !== "string") return;

        const settings = getSettings();
        if (!settings.enabled) return;

        const channelId = String(message.channel_id);
        const messageId = String(message.id);
        const newContent = message.content;

        const existingRecord = getTranslatedRecord(channelId, messageId);
        // Double loop guard: ignore if content matches our own formatted output or unchanged original
        if (
            existingRecord &&
            (newContent === existingRecord.formatted || newContent === existingRecord.original)
        ) {
            return;
        }

        const isInAutoChannel =
            settings.autoTranslateEnabled && settings.autoTranslateChannels.includes(channelId);

        if (!isInAutoChannel && !existingRecord) return;

        // Clear stale record so the edited message can be freshly translated
        if (existingRecord) {
            forgetTranslatedMessage(channelId, messageId);
        }

        if (!isTranslatableText(newContent)) return;

        if (isInAutoChannel) {
            if (settings.skipOwnMessages) {
                const currentUserId = UserStore?.getCurrentUser?.()?.id;
                const authorId =
                    message.author?.id ??
                    MessageStore?.getMessage?.(channelId, messageId)?.author?.id;
                if (currentUserId && authorId && String(authorId) === String(currentUserId)) {
                    return;
                }
            }
            if (
                settings.skipSameLanguage &&
                isLikelyTargetLanguage(newContent, settings.targetLang || "th")
            ) {
                return;
            }
        }

        // Wait a tick for Discord's MessageStore to finish applying the edit before re-translating
        setTimeout(() => {
            translateMessageInPlace(
                { id: messageId, channel_id: channelId, content: newContent },
                isInAutoChannel ? "auto" : "manual"
            ).catch((err) => {
                console.warn("[ChatTranslator] Edited message re-translate failed:", err?.message || err);
            });
        }, 120);
    };

    const onLoadMessagesSuccess = (event: any) => {
        const rawMessages = Array.isArray(event?.messages) ? event.messages : [];
        const channelId = String(
            event?.channelId || event?.channel_id || rawMessages[0]?.channel_id || ""
        );
        if (!channelId) return;

        const settings = getSettings();
        if (!settings.enabled || !settings.autoTranslateEnabled) return;
        if (!settings.autoTranslateChannels.includes(channelId)) return;

        const normalized = rawMessages.map((m: any) =>
            m?.channel_id ? m : { ...m, channel_id: channelId }
        );

        setTimeout(() => {
            if (normalized.length > 0) {
                const candidates = normalized.filter((m: any) => shouldAutoTranslateMessage(m));
                if (candidates.length > 0) {
                    translateMessagesBatchInPlace(candidates, "auto");
                }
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
    FluxDispatcher.subscribe("MESSAGE_UPDATE", onMessageUpdate);
    FluxDispatcher.subscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
    FluxDispatcher.subscribe("LOAD_MESSAGES_AROUND_SUCCESS", onLoadMessagesSuccess);
    FluxDispatcher.subscribe("CHANNEL_SELECT", onChannelSelect);

    return () => {
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessageCreate);
        FluxDispatcher.unsubscribe("MESSAGE_UPDATE", onMessageUpdate);
        FluxDispatcher.unsubscribe("LOAD_MESSAGES_SUCCESS", onLoadMessagesSuccess);
        FluxDispatcher.unsubscribe("LOAD_MESSAGES_AROUND_SUCCESS", onLoadMessagesSuccess);
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onChannelSelect);
    };
}
