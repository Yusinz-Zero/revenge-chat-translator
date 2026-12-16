# Chat Translator — Discord Revenge Plugin

ปลั๊กอินแปลภาษาข้อความสำหรับ **Discord Revenge** (รองรับ Bunny / Vendetta) บนมือถือ

## ฟีเจอร์หลัก
- **โหมดกดค้างเพื่อแปล (Manual):** กดค้างที่ข้อความ → เลือก **แปลภาษา** (กดค้างอีกครั้งเพื่อเลือก **แสดงข้อความต้นฉบับ** ได้)
- **โหมดแปลอัตโนมัติตามห้อง (Auto-Translate):** เพิ่มเลข **Channel ID** ในหน้าตั้งค่าปลั๊กอินเพื่อแปลข้อความใหม่ที่เข้ามาในห้องนั้นอัตโนมัติ
- **รูปแบบการแสดงผลอ่านง่าย:**
  ```
  Original message
  *คำแปลที่เป็นตัวเอียงอยู่บรรทัดล่าง*
  ```
- **ระบบตัวแปลหลายเจ้า + Fallback อัตโนมัติ:**
  - ค่าเริ่มต้นเปิดใช้ **Google Translate** (ฟรี ไม่ต้องใช้ API Key)
  - รองรับการใส่ API Key และเปิดใช้ **Gemini API** หรือ **OpenAI / GPT** (รวมถึง Groq, OpenRouter, DeepSeek)
  - เลือกลำดับความสำคัญ (1 → 2 → 3) และเปิด/ปิดแต่ละตัวแปลได้ในหน้า Settings — หากตัวแรกล้มเหลวจะสลับไปตัวถัดไปอัตโนมัติ

## วิธี Build โปรเจกต์
```powershell
npm install
npm run build
```
ไฟล์ที่พร้อมติดตั้งจะถูกสร้างไว้ใน `dist/chat-translator/`:
- `dist/chat-translator/index.js`
- `dist/chat-translator/manifest.json`

## วิธีติดตั้งลงใน Discord Revenge
### วิธีที่ 1: โฮสต์ฟรีบน GitHub Pages (แนะนำสำหรับใช้ประจำ)
1. Push โค้ดนี้ขึ้น GitHub repository ของคุณ (รวมโฟลเดอร์ `dist/` หรือตั้ง GitHub Actions ให้ build แล้ว deploy โฟลเดอร์ `dist/`)
2. เปิด **GitHub Pages** ให้ชี้ไปที่โฟลเดอร์ที่มี `chat-translator/manifest.json`
3. ในแอป **Discord Revenge** บนมือถือ:
   - ไปที่ **Settings → Revenge → Plugins**
   - กดปุ่ม **+** แล้ววางลิงก์ เช่น `https://<username>.github.io/<repo>/chat-translator/`

### วิธีที่ 2: ทดสอบผ่าน Wi-Fi วงเดียวกัน (Local Server)
1. รันคำสั่ง:
   ```powershell
   npm run serve
   ```
2. หา IP เครื่องคอมพิวเตอร์ในวง Wi-Fi (ใช้ `ipconfig`) เช่น `192.168.1.50`
3. ในแอป **Discord Revenge** → **Plugins** → กด **+** แล้วใส่:
   `http://192.168.1.50:4040/chat-translator/`
