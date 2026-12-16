import { initSettings } from "./settings";
import { patchMessageActionSheet } from "./patches/actionSheet";
import { patchAutoTranslate } from "./patches/autoTranslate";
import Settings from "./ui/Settings";

let patches: Array<() => void> = [];

export default {
    onLoad() {
        initSettings();
        patches = [patchMessageActionSheet(), patchAutoTranslate()];
    },
    onUnload() {
        for (const unpatch of patches) {
            try {
                unpatch();
            } catch (err) {
                console.warn("[ChatTranslator] Unpatch error:", err);
            }
        }
        patches = [];
    },
    settings: Settings,
};
