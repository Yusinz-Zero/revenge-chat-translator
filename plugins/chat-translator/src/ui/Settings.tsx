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
    PROVIDER_META,
    type ProviderId,
    type TranslatorSettings,
} from "../settings";
import { clearTranslationCache, translateText } from "../translator";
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
    dangerBtn: {
        backgroundColor: "#DA373C",
        borderRadius: 8,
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
    badgeWarn: {
        color: "#F0B232",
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

function getProviderDescription(id: ProviderId, uiLang: UILang): string {
    if (id === "google") return t(uiLang, "providerDescGoogle");
    if (id === "gemini") return t(uiLang, "providerDescGemini");
    return t(uiLang, "providerDescOpenAI");
}

export default function Settings() {
    const settings = useProxy(storage) as unknown as TranslatorSettings;
    const uiLang: UILang = settings.uiLang === "th" ? "th" : "en";

    const [channelInput, setChannelInput] = React.useState("");
    const [testing, setTesting] = React.useState(false);
    const [geminiModels, setGeminiModels] = React.useState([] as string[]);
    const [loadingModels, setLoadingModels] = React.useState(false);

    const fetchAvailableGeminiModels = async () => {
        if (loadingModels) return;
        setLoadingModels(true);
        try {
            const list = await listGeminiModels(settings.providers.gemini.apiKey);
            setGeminiModels(list.slice(0, 12));
            if (list.length > 0 && !list.includes(settings.providers.gemini.model)) {
                settings.providers.gemini.model = list[0];
            }
            showToast(`${t(uiLang, "modelsLoaded")} (${list.length})`);
        } catch (err: any) {
            showToast(`${t(uiLang, "modelsFailed")}: ${err?.message || err}`);
        } finally {
            setLoadingModels(false);
        }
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

    const isProviderConfigured = (id: ProviderId): boolean => {
        if (id === "google") return true;
        if (id === "gemini") return Boolean(settings.providers.gemini.apiKey?.trim());
        return Boolean(settings.providers.openai.apiKey?.trim());
    };

    const visibleProviders = settings.providerOrder.filter((id) => isProviderConfigured(id));

    const moveVisibleProvider = (visibleIdx: number, direction: -1 | 1) => {
        const targetVisibleIdx = visibleIdx + direction;
        if (targetVisibleIdx < 0 || targetVisibleIdx >= visibleProviders.length) return;

        const idA = visibleProviders[visibleIdx];
        const idB = visibleProviders[targetVisibleIdx];
        const next = [...settings.providerOrder];
        const idxA = next.indexOf(idA);
        const idxB = next.indexOf(idB);
        if (idxA === -1 || idxB === -1) return;

        next[idxA] = idB;
        next[idxB] = idA;
        settings.providerOrder = next;
    };

    const toggleProvider = (id: ProviderId, value: boolean) => {
        settings.providers[id].enabled = value;
    };

    const runTestTranslation = async () => {
        if (testing) return;
        setTesting(true);
        try {
            clearTranslationCache();
            const res = await translateText("Hello! This is a translation test.");
            showToast(`[${res.providerName}] ${res.translatedText}`);
        } catch (err: any) {
            showToast(err?.message || t(uiLang, "testFailed"));
        } finally {
            setTesting(false);
        }
    };

    const getProviderStatus = (id: ProviderId): { text: string; style: any } => {
        const cfg = settings.providers[id];
        if (!cfg?.enabled) {
            return { text: t(uiLang, "statusDisabled"), style: styles.badgeOff };
        }
        return { text: t(uiLang, "statusReady"), style: styles.badgeOk };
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

            {/* Provider Priority & Fallback (Only configured providers shown, no rank numbers) */}
            <FormSection title={t(uiLang, "providersSection")}>
                <Text style={styles.sectionHint}>{t(uiLang, "providersHint")}</Text>
                {visibleProviders.map((id, idx) => {
                    const meta = PROVIDER_META[id];
                    const status = getProviderStatus(id);
                    const isFirst = idx === 0;
                    const isLast = idx === visibleProviders.length - 1;
                    const showOrderControls = visibleProviders.length > 1;

                    return (
                        <View key={id} style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View style={{ flex: 1, paddingRight: 8 }}>
                                    <Text style={styles.label}>{meta.name}</Text>
                                    <Text style={styles.subLabel}>
                                        {getProviderDescription(id, uiLang)}
                                    </Text>
                                    <Text style={status.style}>{status.text}</Text>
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
                                                onPress={() => moveVisibleProvider(idx, -1)}
                                            >
                                                <Text style={styles.btnText}>▲</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[
                                                    styles.orderBtn,
                                                    isLast && styles.orderBtnDisabled,
                                                ]}
                                                disabled={isLast}
                                                onPress={() => moveVisibleProvider(idx, 1)}
                                            >
                                                <Text style={styles.btnText}>▼</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    <Switch
                                        value={Boolean(settings.providers[id]?.enabled)}
                                        onValueChange={(v: boolean) => toggleProvider(id, v)}
                                    />
                                </View>
                            </View>
                        </View>
                    );
                })}
            </FormSection>

            {/* Gemini API Config */}
            <FormSection title={t(uiLang, "geminiSection")}>
                <View style={styles.card}>
                    <Text style={styles.label}>{t(uiLang, "geminiKeyLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.providers.gemini.apiKey}
                        onChangeText={(text: string) => {
                            settings.providers.gemini.apiKey = text;
                        }}
                        placeholder="AIza..."
                        placeholderTextColor="#72767D"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                    <Text style={styles.label}>{t(uiLang, "modelLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.providers.gemini.model}
                        onChangeText={(text: string) => {
                            settings.providers.gemini.model = text;
                        }}
                        placeholder="gemini-2.5-flash"
                        placeholderTextColor="#72767D"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                    <TouchableOpacity
                        style={[styles.secondaryBtn, { marginBottom: geminiModels.length > 0 ? 10 : 0 }]}
                        onPress={fetchAvailableGeminiModels}
                        disabled={loadingModels}
                    >
                        <Text style={styles.btnText}>
                            {loadingModels ? t(uiLang, "fetchingModels") : t(uiLang, "fetchModels")}
                        </Text>
                    </TouchableOpacity>
                    {geminiModels.length > 0 && (
                        <View style={[styles.chipWrap, { marginBottom: 0 }]}>
                            {geminiModels.map((m: string) => {
                                const active = settings.providers.gemini.model === m;
                                return (
                                    <TouchableOpacity
                                        key={m}
                                        style={[styles.chip, active && styles.chipActive]}
                                        onPress={() => {
                                            settings.providers.gemini.model = m;
                                        }}
                                    >
                                        <Text style={styles.chipText}>{m}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>
            </FormSection>

            {/* OpenAI / Compatible API Config */}
            <FormSection title={t(uiLang, "openaiSection")}>
                <View style={styles.card}>
                    <Text style={styles.label}>{t(uiLang, "baseUrlLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.providers.openai.baseUrl}
                        onChangeText={(text: string) => {
                            settings.providers.openai.baseUrl = text;
                        }}
                        placeholder="https://api.openai.com/v1"
                        placeholderTextColor="#72767D"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.label}>{t(uiLang, "apiKeyLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.providers.openai.apiKey}
                        onChangeText={(text: string) => {
                            settings.providers.openai.apiKey = text;
                        }}
                        placeholder="sk-..."
                        placeholderTextColor="#72767D"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.label}>{t(uiLang, "modelLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={settings.providers.openai.model}
                        onChangeText={(text: string) => {
                            settings.providers.openai.model = text;
                        }}
                        placeholder="gpt-4o-mini"
                        placeholderTextColor="#72767D"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                </View>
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
                            showToast(t(uiLang, "cacheCleared"));
                        }}
                    >
                        <Text style={styles.btnText}>{t(uiLang, "clearCache")}</Text>
                    </TouchableOpacity>
                </View>
            </FormSection>
        </ScrollView>
    );
}
