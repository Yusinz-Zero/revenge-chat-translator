import { findByStoreName } from "@vendetta/metro";
import { React, ReactNative } from "@vendetta/metro/common";
import { storage } from "@vendetta/plugin";
import { useProxy } from "@vendetta/storage";
import { Forms } from "@vendetta/ui/components";
import { showToast } from "@vendetta/ui/toasts";
import { t, type UILang } from "../i18n";
import { translateChannelHistory } from "../patches/autoTranslate";
import {
    COMMON_LANGUAGES,
    createProviderId,
    type CustomProvider,
    type CustomProviderKind,
    type TranslatorSettings,
} from "../settings";
import { clearTranslationCache, getCacheSize, translateText } from "../translator";
import { isDeepLFreeKey } from "../translator/deepl";
import { listGeminiModels } from "../translator/gemini";

const { ScrollView, View, Text, TextInput, TouchableOpacity, Switch, StyleSheet } = ReactNative;
const { FormSection, FormSwitchRow, FormDivider } = Forms;

const ChannelStore = findByStoreName("ChannelStore");
const GuildStore = findByStoreName("GuildStore");

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingHorizontal: 14,
    },
    card: {
        backgroundColor: "rgba(128, 132, 142, 0.14)",
        borderRadius: 12,
        padding: 12,
        marginVertical: 6,
    },
    editorCard: {
        backgroundColor: "rgba(88, 101, 242, 0.12)",
        borderRadius: 12,
        padding: 14,
        marginVertical: 8,
        borderWidth: 1,
        borderColor: "rgba(88, 101, 242, 0.45)",
    },
    sectionHint: {
        color: "#949BA4",
        fontSize: 12,
        marginBottom: 8,
        marginHorizontal: 4,
    },
    label: {
        color: "#DBDEE1",
        fontSize: 14,
        fontWeight: "600",
        marginBottom: 6,
    },
    editorTitle: {
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: "700",
        marginBottom: 10,
    },
    subLabel: {
        color: "#949BA4",
        fontSize: 12,
        marginTop: 2,
    },
    input: {
        backgroundColor: "rgba(0, 0, 0, 0.28)",
        color: "#F2F3F5",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: "rgba(148, 155, 164, 0.25)",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
    },
    rowBetween: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    chipWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        marginBottom: 10,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 16,
        backgroundColor: "rgba(128, 132, 142, 0.2)",
        marginRight: 8,
        marginBottom: 6,
    },
    chipActive: {
        backgroundColor: "#5865F2",
    },
    chipText: {
        color: "#F2F3F5",
        fontSize: 13,
        fontWeight: "600",
    },
    primaryBtn: {
        backgroundColor: "#5865F2",
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    secondaryBtn: {
        backgroundColor: "rgba(128, 132, 142, 0.25)",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        alignItems: "center",
        justifyContent: "center",
    },
    smallEditBtn: {
        backgroundColor: "rgba(128, 132, 142, 0.28)",
        borderRadius: 7,
        paddingHorizontal: 10,
        paddingVertical: 6,
        marginRight: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    dangerBtn: {
        backgroundColor: "#DA373C",
        borderRadius: 7,
        paddingHorizontal: 10,
        paddingVertical: 6,
        alignItems: "center",
        justifyContent: "center",
    },
    orderBtn: {
        backgroundColor: "rgba(128, 132, 142, 0.28)",
        borderRadius: 6,
        width: 32,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        marginRight: 6,
    },
    orderBtnDisabled: {
        opacity: 0.35,
    },
    btnText: {
        color: "#FFFFFF",
        fontSize: 13,
        fontWeight: "600",
    },
    badgeOk: {
        color: "#23A55A",
        fontSize: 11,
        fontWeight: "600",
        marginTop: 2,
    },
    badgeOff: {
        color: "#949BA4",
        fontSize: 11,
        marginTop: 2,
    },
    channelRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: "rgba(148, 155, 164, 0.16)",
    },
    cardActions: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: "rgba(148, 155, 164, 0.16)",
    },
});

function resolveChannelDisplay(channelId: string, uiLang: UILang): string {
    try {
        const ch = ChannelStore?.getChannel?.(channelId);
        if (!ch) return `${t(uiLang, "roomFallback")}: ${channelId}`;
        const name = ch.name ? `#${ch.name}` : t(uiLang, "dmFallback");
        if (ch.guild_id) {
            const guild = GuildStore?.getGuild?.(ch.guild_id);
            if (guild?.name) return `${name} (${guild.name})`;
        }
        return name;
    } catch {
        return `${t(uiLang, "roomFallback")}: ${channelId}`;
    }
}

export default function Settings() {
    const settings = useProxy(storage) as unknown as TranslatorSettings;
    const uiLang: UILang = settings.uiLang === "th" ? "th" : "en";

    const [channelInput, setChannelInput] = React.useState("");
    const [testing, setTesting] = React.useState(false);
    const [cacheCount, setCacheCount] = React.useState(() => getCacheSize());

    // Add / Edit Provider modal-like inline editor state
    const [editorOpen, setEditorOpen] = React.useState(false);
    const [editingId, setEditingId] = React.useState(null as string | null);
    const [draftKind, setDraftKind] = React.useState("openai" as CustomProviderKind);
    const [draftName, setDraftName] = React.useState("");
    const [draftBaseUrl, setDraftBaseUrl] = React.useState("https://api.openai.com/v1");
    const [draftApiKey, setDraftApiKey] = React.useState("");
    const [draftModel, setDraftModel] = React.useState("gpt-4o-mini");
    const [geminiModels, setGeminiModels] = React.useState([] as string[]);
    const [loadingModels, setLoadingModels] = React.useState(false);

    const openAddEditor = () => {
        setEditingId(null);
        setDraftKind("openai");
        setDraftName("");
        setDraftBaseUrl("https://api.openai.com/v1");
        setDraftApiKey("");
        setDraftModel("gpt-4o-mini");
        setGeminiModels([]);
        setEditorOpen(true);
    };

    const openEditEditor = (prov: CustomProvider) => {
        setEditingId(prov.id);
        setDraftKind(prov.kind);
        setDraftName(prov.name);
        setDraftBaseUrl(prov.baseUrl || "https://api.openai.com/v1");
        setDraftApiKey(prov.apiKey);
        setDraftModel(prov.model);
        setGeminiModels([]);
        setEditorOpen(true);
    };

    const closeEditor = () => {
        setEditorOpen(false);
        setEditingId(null);
        setGeminiModels([]);
    };

    const switchDraftKind = (kind: CustomProviderKind) => {
        setDraftKind(kind);
        setGeminiModels([]);
        if (!editingId) {
            if (kind === "deepl") {
                setDraftModel("");
            } else if (kind === "gemini") {
                setDraftModel("gemini-2.5-flash");
            } else {
                setDraftBaseUrl("https://api.openai.com/v1");
                setDraftModel("gpt-4o-mini");
            }
        }
    };

    const fetchDraftGeminiModels = async () => {
        if (loadingModels) return;
        setLoadingModels(true);
        try {
            const list = await listGeminiModels(draftApiKey);
            setGeminiModels(list.slice(0, 12));
            if (list.length > 0 && !list.includes(draftModel)) {
                setDraftModel(list[0]);
            }
            showToast(`${t(uiLang, "modelsLoaded")} (${list.length})`);
        } catch (err: any) {
            showToast(`${t(uiLang, "modelsFailed")}: ${err?.message || err}`);
        } finally {
            setLoadingModels(false);
        }
    };

    const saveDraftProvider = () => {
        const name = draftName.trim();
        const apiKey = draftApiKey.trim();
        const model = draftModel.trim();
        const baseUrl = draftBaseUrl.trim();

        if (!name) {
            showToast(t(uiLang, "errNameRequired"));
            return;
        }
        if (!apiKey) {
            showToast(t(uiLang, "errKeyRequired"));
            return;
        }
        if (draftKind === "openai" && !/^https?:\/\/.+/i.test(baseUrl)) {
            showToast(t(uiLang, "errUrlInvalid"));
            return;
        }
        if (draftKind !== "deepl" && !model) {
            showToast(t(uiLang, "errModelRequired"));
            return;
        }

        const currentList = Array.isArray(settings.customProviders)
            ? [...settings.customProviders]
            : [];

        if (editingId) {
            const updated = currentList.map((p) =>
                p.id === editingId
                    ? {
                          ...p,
                          kind: draftKind,
                          name,
                          apiKey,
                          model,
                          baseUrl: draftKind === "openai" ? baseUrl : undefined,
                      }
                    : p
            );
            settings.customProviders = updated;
            showToast(t(uiLang, "providerUpdated"));
        } else {
            const newId = createProviderId();
            const created: CustomProvider = {
                id: newId,
                kind: draftKind,
                name,
                enabled: true,
                apiKey,
                model,
                baseUrl: draftKind === "openai" ? baseUrl : undefined,
            };
            settings.customProviders = [...currentList, created];
            // Put newly added provider at the top of priority order above Google
            const order = Array.isArray(settings.providerOrder)
                ? settings.providerOrder.filter((id) => id !== newId)
                : ["google"];
            settings.providerOrder = [newId, ...order];
            showToast(t(uiLang, "providerAdded"));
        }

        closeEditor();
    };

    const removeCustomProvider = (id: string) => {
        settings.customProviders = (settings.customProviders || []).filter((p) => p.id !== id);
        settings.providerOrder = (settings.providerOrder || ["google"]).filter(
            (pid) => pid !== id
        );
        if (editingId === id) {
            closeEditor();
        }
        showToast(t(uiLang, "providerRemoved"));
    };

    const toggleProvider = (id: string, value: boolean) => {
        if (id === "google") {
            settings.googleEnabled = value;
            return;
        }
        settings.customProviders = (settings.customProviders || []).map((p) =>
            p.id === id ? { ...p, enabled: value } : p
        );
    };

    const customById = new Map<string, CustomProvider>(
        (settings.customProviders || []).map((p) => [p.id, p])
    );
    const orderedIds = (settings.providerOrder || ["google"]).filter(
        (id) => id === "google" || customById.has(id)
    );
    if (!orderedIds.includes("google")) orderedIds.push("google");

    const moveProvider = (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= orderedIds.length) return;
        const next = [...orderedIds];
        const tmp = next[index];
        next[index] = next[target];
        next[target] = tmp;
        settings.providerOrder = next;
    };

    const addChannel = () => {
        const cleaned = channelInput.trim();
        if (!/^\d{15,22}$/.test(cleaned)) {
            showToast(t(uiLang, "invalidChannelId"));
            return;
        }
        if (settings.autoTranslateChannels.includes(cleaned)) {
            showToast(t(uiLang, "channelExists"));
            return;
        }
        settings.autoTranslateChannels = [...settings.autoTranslateChannels, cleaned];
        setChannelInput("");
        showToast(t(uiLang, "channelAdded"));
        translateChannelHistory(cleaned);
    };

    const removeChannel = (id: string) => {
        settings.autoTranslateChannels = settings.autoTranslateChannels.filter((c) => c !== id);
        showToast(t(uiLang, "channelRemoved"));
    };

    const runTestTranslation = async () => {
        if (testing) return;
        setTesting(true);
        try {
            const res = await translateText("Hello! This is a translation test.", "manual", true);
            setCacheCount(getCacheSize());
            showToast(`[${res.providerName}] ${res.translatedText}`);
        } catch (err: any) {
            showToast(err?.message || t(uiLang, "testFailed"));
        } finally {
            setTesting(false);
        }
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={{ paddingBottom: 96 }}
        >
            {/* UI Language Switcher (Base EN + Thai) */}
            <FormSection title={t(uiLang, "uiLangSection")}>
                <View style={styles.card}>
                    <View style={[styles.chipWrap, { marginBottom: 0 }]}>
                        <TouchableOpacity
                            style={[styles.chip, uiLang === "en" && styles.chipActive]}
                            onPress={() => {
                                settings.uiLang = "en";
                            }}
                        >
                            <Text style={styles.chipText}>English (Default)</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.chip, uiLang === "th" && styles.chipActive]}
                            onPress={() => {
                                settings.uiLang = "th";
                            }}
                        >
                            <Text style={styles.chipText}>ภาษาไทย</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </FormSection>

            {/* General Settings */}
            <FormSection title={t(uiLang, "generalSection")}>
                <FormSwitchRow
                    label={t(uiLang, "enablePlugin")}
                    subLabel={t(uiLang, "enablePluginDesc")}
                    value={settings.enabled}
                    onValueChange={(v: boolean) => {
                        settings.enabled = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "manualMode")}
                    subLabel={t(uiLang, "manualModeDesc")}
                    value={settings.manualTranslateEnabled}
                    onValueChange={(v: boolean) => {
                        settings.manualTranslateEnabled = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "autoMode")}
                    subLabel={t(uiLang, "autoModeDesc")}
                    value={settings.autoTranslateEnabled}
                    onValueChange={(v: boolean) => {
                        settings.autoTranslateEnabled = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "showProvider")}
                    subLabel={t(uiLang, "showProviderDesc")}
                    value={settings.showProviderLabel}
                    onValueChange={(v: boolean) => {
                        settings.showProviderLabel = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "skipOwn")}
                    subLabel={t(uiLang, "skipOwnDesc")}
                    value={settings.skipOwnMessages}
                    onValueChange={(v: boolean) => {
                        settings.skipOwnMessages = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "skipSameLang")}
                    subLabel={t(uiLang, "skipSameLangDesc")}
                    value={settings.skipSameLanguage}
                    onValueChange={(v: boolean) => {
                        settings.skipSameLanguage = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "autoFreeOnly")}
                    subLabel={t(uiLang, "autoFreeOnlyDesc")}
                    value={settings.autoUseFreeOnly}
                    onValueChange={(v: boolean) => {
                        settings.autoUseFreeOnly = v;
                    }}
                />
                <FormDivider />
                <FormSwitchRow
                    label={t(uiLang, "persistCache")}
                    subLabel={t(uiLang, "persistCacheDesc")}
                    value={settings.persistCache}
                    onValueChange={(v: boolean) => {
                        settings.persistCache = v;
                    }}
                />
            </FormSection>

            {/* Target Language */}
            <FormSection title={t(uiLang, "targetLangSection")}>
                <View style={styles.card}>
                    <View style={styles.chipWrap}>
                        {COMMON_LANGUAGES.map((lang) => {
                            const active = settings.targetLang === lang.code;
                            return (
                                <TouchableOpacity
                                    key={lang.code}
                                    style={[styles.chip, active && styles.chipActive]}
                                    onPress={() => {
                                        settings.targetLang = lang.code;
                                    }}
                                >
                                    <Text style={styles.chipText}>{lang.label}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    <Text style={styles.label}>{t(uiLang, "targetLangLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.targetLang}
                        onChangeText={(text: string) => {
                            settings.targetLang = text.trim();
                        }}
                        placeholder="th"
                        placeholderTextColor="#72767D"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                </View>
            </FormSection>

            {/* Auto-Translate Channels */}
            <FormSection title={t(uiLang, "channelsSection")}>
                <Text style={styles.sectionHint}>{t(uiLang, "channelsHint")}</Text>
                <View style={styles.card}>
                    <View style={styles.row}>
                        <TextInput
                            style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8 }]}
                            value={channelInput}
                            onChangeText={setChannelInput}
                            placeholder={t(uiLang, "channelPlaceholder")}
                            placeholderTextColor="#72767D"
                            keyboardType="numeric"
                        />
                        <TouchableOpacity style={styles.primaryBtn} onPress={addChannel}>
                            <Text style={styles.btnText}>{t(uiLang, "addChannel")}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={{ marginTop: 10 }}>
                        {settings.autoTranslateChannels.length === 0 ? (
                            <Text style={styles.subLabel}>{t(uiLang, "noChannels")}</Text>
                        ) : (
                            settings.autoTranslateChannels.map((chId) => (
                                <View key={chId} style={styles.channelRow}>
                                    <View style={{ flex: 1, paddingRight: 8 }}>
                                        <Text style={styles.label}>
                                            {resolveChannelDisplay(chId, uiLang)}
                                        </Text>
                                        <Text style={styles.subLabel}>ID: {chId}</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.dangerBtn}
                                        onPress={() => removeChannel(chId)}
                                    >
                                        <Text style={styles.btnText}>{t(uiLang, "remove")}</Text>
                                    </TouchableOpacity>
                                </View>
                            ))
                        )}
                    </View>
                </View>
            </FormSection>

            {/* Translation Providers List + Add/Edit/Remove */}
            <FormSection title={t(uiLang, "providersSection")}>
                <Text style={styles.sectionHint}>{t(uiLang, "providersHint")}</Text>

                {orderedIds.map((id, idx) => {
                    const isGoogle = id === "google";
                    const custom = isGoogle ? null : customById.get(id) || null;
                    if (!isGoogle && !custom) return null;

                    const isFirst = idx === 0;
                    const isLast = idx === orderedIds.length - 1;
                    const showOrderControls = orderedIds.length > 1;
                    const isEnabled = isGoogle
                        ? Boolean(settings.googleEnabled)
                        : Boolean(custom?.enabled);

                    const title = isGoogle ? "Google Translate" : custom!.name;
                    const subtitle = isGoogle
                        ? t(uiLang, "providerDescGoogle")
                        : custom!.kind === "deepl"
                          ? `DeepL · ${isDeepLFreeKey(custom!.apiKey) ? "Free" : "Pro"}`
                          : `${custom!.kind === "gemini" ? "Gemini" : "Other"} · ${custom!.model}`;

                    return (
                        <View key={id} style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View style={{ flex: 1, paddingRight: 8 }}>
                                    <Text style={styles.label}>{title}</Text>
                                    <Text style={styles.subLabel}>{subtitle}</Text>
                                    <Text style={isEnabled ? styles.badgeOk : styles.badgeOff}>
                                        {isEnabled
                                            ? t(uiLang, "statusReady")
                                            : t(uiLang, "statusDisabled")}
                                    </Text>
                                </View>
                                <View style={styles.row}>
                                    {showOrderControls && (
                                        <>
                                            <TouchableOpacity
                                                style={[
                                                    styles.orderBtn,
                                                    isFirst && styles.orderBtnDisabled,
                                                ]}
                                                disabled={isFirst}
                                                onPress={() => moveProvider(idx, -1)}
                                            >
                                                <Text style={styles.btnText}>▲</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[
                                                    styles.orderBtn,
                                                    isLast && styles.orderBtnDisabled,
                                                ]}
                                                disabled={isLast}
                                                onPress={() => moveProvider(idx, 1)}
                                            >
                                                <Text style={styles.btnText}>▼</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    <Switch
                                        value={isEnabled}
                                        onValueChange={(v: boolean) => toggleProvider(id, v)}
                                    />
                                </View>
                            </View>

                            {!isGoogle && custom && (
                                <View style={styles.cardActions}>
                                    <TouchableOpacity
                                        style={styles.smallEditBtn}
                                        onPress={() => openEditEditor(custom)}
                                    >
                                        <Text style={styles.btnText}>{t(uiLang, "edit")}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.dangerBtn}
                                        onPress={() => removeCustomProvider(custom.id)}
                                    >
                                        <Text style={styles.btnText}>{t(uiLang, "remove")}</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    );
                })}

                {!editorOpen ? (
                    <TouchableOpacity
                        style={[styles.primaryBtn, { marginTop: 8 }]}
                        onPress={openAddEditor}
                    >
                        <Text style={styles.btnText}>{t(uiLang, "addProviderBtn")}</Text>
                    </TouchableOpacity>
                ) : (
                    <View style={styles.editorCard}>
                        <Text style={styles.editorTitle}>
                            {editingId
                                ? t(uiLang, "editProviderTitle")
                                : t(uiLang, "addProviderTitle")}
                        </Text>

                        <Text style={styles.label}>{t(uiLang, "providerTypeLabel")}</Text>
                        <View style={styles.chipWrap}>
                            <TouchableOpacity
                                style={[styles.chip, draftKind === "deepl" && styles.chipActive]}
                                onPress={() => switchDraftKind("deepl")}
                            >
                                <Text style={styles.chipText}>{t(uiLang, "typeDeepL")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.chip, draftKind === "gemini" && styles.chipActive]}
                                onPress={() => switchDraftKind("gemini")}
                            >
                                <Text style={styles.chipText}>{t(uiLang, "typeGemini")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.chip, draftKind === "openai" && styles.chipActive]}
                                onPress={() => switchDraftKind("openai")}
                            >
                                <Text style={styles.chipText}>{t(uiLang, "typeOther")}</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.label}>{t(uiLang, "providerNameLabel")}</Text>
                        <TextInput
                            style={styles.input}
                            value={draftName}
                            onChangeText={setDraftName}
                            placeholder={
                                draftKind === "deepl"
                                    ? t(uiLang, "providerNamePlaceholderDeepL")
                                    : draftKind === "gemini"
                                      ? t(uiLang, "providerNamePlaceholderGemini")
                                      : t(uiLang, "providerNamePlaceholderOther")
                            }
                            placeholderTextColor="#72767D"
                        />

                        {draftKind === "openai" && (
                            <>
                                <Text style={styles.label}>{t(uiLang, "baseUrlLabel")}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={draftBaseUrl}
                                    onChangeText={setDraftBaseUrl}
                                    placeholder="https://api.openai.com/v1"
                                    placeholderTextColor="#72767D"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                />
                            </>
                        )}

                        <Text style={styles.label}>{t(uiLang, "apiKeyLabel")}</Text>
                        <TextInput
                            style={styles.input}
                            value={draftApiKey}
                            onChangeText={setDraftApiKey}
                            placeholder={
                                draftKind === "deepl"
                                    ? "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx:fx"
                                    : draftKind === "gemini"
                                      ? "AIza..."
                                      : "sk-..."
                            }
                            placeholderTextColor="#72767D"
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        {draftKind === "deepl" && (
                            <Text style={[styles.sectionHint, { marginTop: -4, marginBottom: 10 }]}>
                                {t(uiLang, "deeplKeyHint")}
                            </Text>
                        )}

                        {draftKind !== "deepl" && (
                            <>
                                <Text style={styles.label}>{t(uiLang, "modelLabel")}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={draftModel}
                                    onChangeText={setDraftModel}
                                    placeholder={
                                        draftKind === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini"
                                    }
                                    placeholderTextColor="#72767D"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                />
                            </>
                        )}

                        {draftKind === "gemini" && (
                            <>
                                <TouchableOpacity
                                    style={[
                                        styles.secondaryBtn,
                                        { marginBottom: geminiModels.length > 0 ? 10 : 12 },
                                    ]}
                                    onPress={fetchDraftGeminiModels}
                                    disabled={loadingModels}
                                >
                                    <Text style={styles.btnText}>
                                        {loadingModels
                                            ? t(uiLang, "fetchingModels")
                                            : t(uiLang, "fetchModels")}
                                    </Text>
                                </TouchableOpacity>

                                {geminiModels.length > 0 && (
                                    <View style={styles.chipWrap}>
                                        {geminiModels.map((m: string) => {
                                            const active = draftModel === m;
                                            return (
                                                <TouchableOpacity
                                                    key={m}
                                                    style={[
                                                        styles.chip,
                                                        active && styles.chipActive,
                                                    ]}
                                                    onPress={() => setDraftModel(m)}
                                                >
                                                    <Text style={styles.chipText}>{m}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </>
                        )}

                        <View style={styles.row}>
                            <TouchableOpacity
                                style={[styles.primaryBtn, { flex: 1, marginRight: 8 }]}
                                onPress={saveDraftProvider}
                            >
                                <Text style={styles.btnText}>{t(uiLang, "save")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.secondaryBtn, { flex: 1 }]}
                                onPress={closeEditor}
                            >
                                <Text style={styles.btnText}>{t(uiLang, "cancel")}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </FormSection>

            {/* Tools */}
            <FormSection title={t(uiLang, "toolsSection")}>
                <View style={styles.card}>
                    <TouchableOpacity
                        style={[styles.primaryBtn, { marginBottom: 8 }]}
                        onPress={runTestTranslation}
                        disabled={testing}
                    >
                        <Text style={styles.btnText}>
                            {testing ? t(uiLang, "testing") : t(uiLang, "testTranslate")}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => {
                            clearTranslationCache();
                            setCacheCount(0);
                            showToast(t(uiLang, "cacheCleared"));
                        }}
                    >
                        <Text style={styles.btnText}>
                            {t(uiLang, "clearCache")} ({cacheCount} {t(uiLang, "savedCount")})
                        </Text>
                    </TouchableOpacity>
                </View>
            </FormSection>
        </ScrollView>
    );
}
