import { findByProps } from "@vendetta/metro";
import { React } from "@vendetta/metro/common";
import { after, before } from "@vendetta/patcher";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { Forms } from "@vendetta/ui/components";
import { showToast } from "@vendetta/ui/toasts";
import { findInReactTree } from "@vendetta/utils";
import { t } from "../i18n";
import { getSettings } from "../settings";
import {
    isMessageTranslated,
    restoreOriginalMessage,
    translateMessageInPlace,
} from "./messageUpdater";

const LazyActionSheet = findByProps("openLazy", "hideActionSheet");
const ActionSheetRowModule = findByProps("ActionSheetRow");
const { FormRow } = Forms;

function getTranslateIcon() {
    return (
        getAssetIDByName("LanguageIcon") ??
        getAssetIDByName("ic_locale_24px") ??
        getAssetIDByName("GlobeEarthIcon")
    );
}

function findActionButtonsArray(res: any): { buttons: any[]; useActionSheetRow: boolean } | null {
    const modernList = findInReactTree(
        res,
        (node) =>
            Array.isArray(node) &&
            node.some(
                (child) =>
                    child?.type?.name === "ActionSheetRow" ||
                    child?.type?.displayName === "ActionSheetRow"
            )
    );
    if (Array.isArray(modernList)) {
        return { buttons: modernList, useActionSheetRow: true };
    }

    const legacyList = findInReactTree(
        res,
        (node) =>
            Array.isArray(node) &&
            node.some(
                (child) =>
                    child?.props?.message !== undefined ||
                    child?.type?.name === "ButtonRow" ||
                    child?.type?.name === "FormRow"
            )
    );
    if (Array.isArray(legacyList)) {
        return { buttons: legacyList, useActionSheetRow: false };
    }

    return null;
}

export function patchMessageActionSheet(): () => void {
    if (!LazyActionSheet) {
        console.warn("[ChatTranslator] LazyActionSheet module not found.");
        return () => {};
    }

    return before("openLazy", LazyActionSheet, ([component, key, msg]) => {
        if (key !== "MessageLongPressActionSheet") return;

        const settings = getSettings();
        if (!settings.enabled || !settings.manualTranslateEnabled) return;

        const message = msg?.message;
        if (!message?.content?.trim()) return;

        component.then((instance: any) => {
            if (!instance) return;

            const unpatch = after("default", instance, (_args, res) => {
                unpatch();

                const target = findActionButtonsArray(res);
                if (!target) return;

                const uiLang = getSettings().uiLang;
                const alreadyTranslated = isMessageTranslated(message);
                const label = alreadyTranslated
                    ? t(uiLang, "actionShowOriginal")
                    : t(uiLang, "actionTranslate");
                const iconId = getTranslateIcon();

                const onPress = async () => {
                    LazyActionSheet.hideActionSheet();

                    if (alreadyTranslated) {
                        restoreOriginalMessage(message);
                        showToast(t(uiLang, "toastRestored"), iconId);
                        return;
                    }

                    try {
                        showToast(t(uiLang, "toastTranslating"), iconId);
                        const changed = await translateMessageInPlace(message, "manual");
                        if (!changed) {
                            showToast(t(uiLang, "toastNoChange"), iconId);
                        }
                    } catch (err: any) {
                        showToast(
                            err?.message || t(uiLang, "toastTranslateError"),
                            getAssetIDByName("Small")
                        );
                    }
                };

                const ActionSheetRow = ActionSheetRowModule?.ActionSheetRow;
                let rowElement: any;

                if (target.useActionSheetRow && ActionSheetRow) {
                    const RowIcon = ActionSheetRow.Icon;
                    rowElement = React.createElement(ActionSheetRow, {
                        key: "chat-translator-action",
                        label,
                        icon:
                            RowIcon && iconId
                                ? React.createElement(RowIcon, { source: iconId })
                                : undefined,
                        onPress,
                    });
                } else if (FormRow) {
                    rowElement = React.createElement(FormRow, {
                        key: "chat-translator-action",
                        label,
                        leading: iconId
                            ? React.createElement(FormRow.Icon, { source: iconId })
                            : undefined,
                        onPress,
                    });
                }

                if (rowElement) {
                    target.buttons.push(rowElement);
                }
            });
        });
    });
}
