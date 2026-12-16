export type UILang = "en" | "th";

const DICT = {
    en: {
        uiLangSection: "UI Language",
        generalSection: "General Settings",
        enablePlugin: "Enable Plugin",
        enablePluginDesc: "Master switch to enable or disable all features",
        manualMode: "Long-Press Translate (Manual)",
        manualModeDesc: "Adds a 'Translate' button to the message long-press menu",
        autoMode: "Auto-Translate Selected Channels",
        autoModeDesc: "Automatically translates messages in the channels listed below",
        showProvider: "Show Provider Label",
        showProviderDesc: "Displays a small credit line (e.g. 'Translated by Google') below the translation",
        skipOwn: "Skip Own Messages (Auto)",
        skipOwnDesc: "Do not auto-translate messages sent by yourself",
        skipSameLang: "Skip Messages Already in Target Language (Auto)",
        skipSameLangDesc: "Saves API quota when messages are already in your target language",

        targetLangSection: "Target Language",
        targetLangLabel: "Language Code (e.g. th, en, ja, ko, zh-CN)",

        channelsSection: "Auto-Translate Channels (Channel IDs)",
        channelsHint: "Enable Developer Mode in Discord -> Long-press a channel -> Copy Channel ID, then paste it here.",
        channelPlaceholder: "Paste numeric Channel ID...",
        addChannel: "Add",
        noChannels: "No channels added yet. Add at least 1 Channel ID to use Auto-Translate.",
        remove: "Remove",
        invalidChannelId: "Please enter a valid numeric Channel ID",
        channelExists: "This channel is already added",
        channelAdded: "Channel added to Auto-Translate",
        channelRemoved: "Channel removed",

        providersSection: "Translation Providers",
        providersHint: "Providers are tried from top to bottom. If the top one fails, it automatically falls back to the next enabled provider. Add an API Key below to show Gemini or OpenAI here.",
        statusReady: "Enabled and ready",
        statusDisabled: "Disabled",

        providerDescGoogle: "Free default translator, no API key required",
        providerDescGemini: "Google AI Studio — natural slang & chat context",
        providerDescOpenAI: "Supports OpenAI GPT, Groq, OpenRouter, DeepSeek",

        geminiSection: "Gemini API Settings (Optional)",
        geminiKeyLabel: "Gemini API Key",
        modelLabel: "Model",
        fetchModels: "Load Available Models",
        fetchingModels: "Loading models...",
        modelsLoaded: "Loaded available models",
        modelsFailed: "Failed to load models",

        openaiSection: "OpenAI / GPT / Compatible Settings (Optional)",
        baseUrlLabel: "API Base URL",
        apiKeyLabel: "API Key",

        toolsSection: "Tools & Testing",
        testTranslate: "Test Translation (Using Current Priority)",
        testing: "Testing...",
        testFailed: "Test translation failed",
        clearCache: "Clear Translation Cache",
        cacheCleared: "Translation cache cleared",

        actionTranslate: "Translate",
        actionShowOriginal: "Show Original",
        toastTranslating: "Translating message...",
        toastRestored: "Restored original message",
        toastNoChange: "Message does not need translation or is already translating",
        toastTranslateError: "Failed to translate message",
        translatedBy: "Translated by",
        roomFallback: "Channel ID",
        dmFallback: "DM / Private Channel",
    },
    th: {
        uiLangSection: "ภาษาหน้าตั้งค่า (UI Language)",
        generalSection: "การตั้งค่าทั่วไป",
        enablePlugin: "เปิดใช้งานปลั๊กอิน",
        enablePluginDesc: "สวิตช์หลักสำหรับเปิด/ปิดการทำงานทั้งหมด",
        manualMode: "โหมดกดค้างเพื่อแปล (Manual)",
        manualModeDesc: "เพิ่มปุ่ม 'แปลภาษา' เมื่อกดค้างที่ข้อความ",
        autoMode: "โหมดแปลอัตโนมัติในห้องที่เลือก (Auto)",
        autoModeDesc: "แปลข้อความในห้องที่กำหนดไว้ด้านล่างโดยอัตโนมัติ",
        showProvider: "แสดงชื่อตัวแปลใต้คำแปล",
        showProviderDesc: "แสดงข้อความเล็กๆ เช่น 'แปลโดย Google Translate' ใต้คำแปล",
        skipOwn: "ข้ามข้อความของตัวเอง (Auto)",
        skipOwnDesc: "ไม่แปลอัตโนมัติเมื่อเป็นข้อความที่เราส่งเอง",
        skipSameLang: "ข้ามข้อความที่เป็นภาษาเป้าหมายอยู่แล้ว (Auto)",
        skipSameLangDesc: "ช่วยประหยัดโควต้า API เมื่อข้อความเป็นภาษาเป้าหมายอยู่แล้ว",

        targetLangSection: "ภาษาเป้าหมาย (Target Language)",
        targetLangLabel: "รหัสภาษา (เช่น th, en, ja, ko, zh-CN)",

        channelsSection: "ห้องที่แปลอัตโนมัติ (Channel IDs)",
        channelsHint: "เปิด Developer Mode ใน Discord -> กดค้างที่ชื่อห้อง -> คัดลอก Channel ID แล้วนำมาวางที่นี่",
        channelPlaceholder: "วางเลข Channel ID ที่นี่...",
        addChannel: "เพิ่มห้อง",
        noChannels: "ยังไม่ได้เพิ่มห้อง กรุณาเพิ่มอย่างน้อย 1 ห้องเพื่อใช้งานโหมดแปลอัตโนมัติ",
        remove: "ลบ",
        invalidChannelId: "กรุณาใส่ Channel ID ที่เป็นตัวเลขให้ถูกต้อง",
        channelExists: "ห้องนี้ถูกเพิ่มไว้แล้ว",
        channelAdded: "เพิ่มห้องแปลอัตโนมัติแล้ว",
        channelRemoved: "ลบห้องออกแล้ว",

        providersSection: "ตัวแปลภาษาและลำดับการใช้งาน",
        providersHint: "ระบบจะลองแปลจากบนลงล่าง หากตัวบนแปลไม่ได้จะสลับไปตัวถัดไปที่เปิดอยู่อัตโนมัติ (ใส่ API Key ด้านล่างเพื่อให้ Gemini หรือ OpenAI แสดงที่นี่)",
        statusReady: "เปิดใช้งานและพร้อมทำงาน",
        statusDisabled: "ปิดใช้งานอยู่",

        providerDescGoogle: "ตัวแปลพื้นฐาน ฟรี ไม่ต้องใส่ API Key",
        providerDescGemini: "Google AI Studio แปลภาษาพูดและสแลงเป็นธรรมชาติ",
        providerDescOpenAI: "รองรับ OpenAI GPT, Groq, OpenRouter, DeepSeek",

        geminiSection: "ตั้งค่า Gemini API (ตัวเลือกเสริม)",
        geminiKeyLabel: "Gemini API Key",
        modelLabel: "Model",
        fetchModels: "ดึงรายชื่อโมเดลที่ใช้ได้กับ Key นี้",
        fetchingModels: "กำลังโหลดรายชื่อโมเดล...",
        modelsLoaded: "โหลดรายชื่อโมเดลสำเร็จ",
        modelsFailed: "ดึงรายชื่อโมเดลไม่สำเร็จ",

        openaiSection: "ตั้งค่า OpenAI / GPT / Compatible (ตัวเลือกเสริม)",
        baseUrlLabel: "API Base URL",
        apiKeyLabel: "API Key",

        toolsSection: "เครื่องมือทดสอบ",
        testTranslate: "ทดสอบการแปล (ตามลำดับที่ตั้งไว้)",
        testing: "กำลังทดสอบ...",
        testFailed: "ทดสอบการแปลไม่สำเร็จ",
        clearCache: "ล้าง Cache คำแปล",
        cacheCleared: "ล้าง Cache คำแปลแล้ว",

        actionTranslate: "แปลภาษา",
        actionShowOriginal: "แสดงข้อความต้นฉบับ",
        toastTranslating: "กำลังแปลข้อความ...",
        toastRestored: "คืนค่าข้อความต้นฉบับแล้ว",
        toastNoChange: "ข้อความนี้ไม่ต้องแปลหรือกำลังแปลอยู่",
        toastTranslateError: "แปลข้อความไม่สำเร็จ",
        translatedBy: "แปลโดย",
        roomFallback: "ห้อง ID",
        dmFallback: "DM / ห้องส่วนตัว",
    },
} as const;

export type I18nKey = keyof typeof DICT.en;

export function t(lang: UILang | undefined, key: I18nKey): string {
    const table = lang === "th" ? DICT.th : DICT.en;
    return table[key];
}
