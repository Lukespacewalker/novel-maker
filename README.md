# Novel Maker

แอปเขียนและอ่านนิยายในเครื่อง ใช้ **Bun + SvelteKit + TypeScript** เปิดผ่าน Browser และเก็บงานเป็น Markdown จริงใน Folder ของแต่ละเรื่อง

สถานะ: เวอร์ชันทดลองสำหรับงานเขียนในเครื่อง การใช้ Subscription ทั้งสองค่ายและข้อกำหนดบางส่วนยังไม่ผ่านการตรวจรับครบ ดู [หลักฐานและงานที่เหลือ](docs/verification/acceptance.md)

## เปิดแอปบน Windows

เปิด PowerShell ใน Folder นี้ แล้วรัน:

```powershell
.\Start-NovelMaker.ps1
```

สคริปต์เตรียม Bun 1.4.4 ภายใน `.local/tools` หากยังไม่มี ติดตั้งแพ็กเกจตาม `bun.lock` สร้าง Production build แล้วเปิด Browser ที่ `http://127.0.0.1:4173` พร้อม session ของแอป การติดตั้งครั้งแรกต้องใช้อินเทอร์เน็ต หาก PowerShell บล็อกสคริปต์ ใช้ `powershell -ExecutionPolicy Bypass -File .\Start-NovelMaker.ps1` สำหรับการเรียกครั้งนี้

เก็บ Terminal ไว้ระหว่างใช้งาน กด Ctrl+C เพื่อหยุด เปิดผ่านสคริปต์อีกครั้งหลัง restart เพื่อรับ session ใหม่ การเปิด URL เปล่าใน Browser ที่ยังไม่มี session จะใช้งาน API ไม่ได้ ตัว Bun ทั่วเครื่องไม่ถูกเปลี่ยน; adapter รุ่นนี้ต้องใช้ Bun 1.4 ขึ้นไป

## เริ่มเขียน

1. กด **สร้างเรื่องใหม่** ใส่ชื่อเรื่องและชื่อ Folder เริ่มเขียนบทแรกได้ทันที
2. แถบ **วางเรื่อง** ใช้แก้ Plot, Outline, กติกา AI, ตัวละครและข้อมูลโลก
3. แถบ **บทนิยาย** ใช้เพิ่มบท เรียงบท และเลือก Beat สลับ **เขียน / Markdown / อ่าน** ได้
4. เปิดแผง Outline เพื่อดูเหตุการณ์ของ Beat แบ่ง รวม ทำสำเนา หรือย้ายลำดับ พร้อมปรับ Outline คู่กัน
5. บันทึกอัตโนมัติหลังหยุดพิมพ์ 800ms หรือกด Ctrl+S ปุ่มประวัติใช้เปรียบเทียบและย้อนรายการ รวมถึงกู้เอกสารที่เก็บในถัง

เมื่อไฟล์ถูกแก้จากภายนอก แอปแสดงฉบับบนเครื่องให้เทียบกับ editor ก่อนเลือก ถ้าอีกแท็บถือสิทธิ์แก้ไขอยู่ แท็บนี้เปิดอ่านและขอสิทธิ์ใหม่ภายหลังได้ โหมด Markdown ใช้แก้รูปแบบที่ rich editor ไม่รองรับ เช่น raw HTML/code/table เครื่องหมายโครงสร้างต้องถูกต้องจึงกลับเข้า rich editor ได้

## ไฟล์ของเรื่อง

```text
my-story/
  novel.json                 # ชื่อเรื่อง ลำดับบท และตำแหน่งไฟล์
  AGENTS.md                  # กติกาของผู้ช่วยเขียน
  plots.md
  outlines/outline-001.md
  chapters/chapter-001.md
  characters/                # Identity, Appearance, Role, Goals, State
  lores/
  .novel/                    # ประวัติ journal ข้อเสนอ AI และสถานะ UI
```

ลำดับบทอ้างจาก `novel.json` ไม่อ้างจากเลขในชื่อไฟล์ บท/ตัวละครใหม่อาจใช้ ID ในชื่อไฟล์ IDs ของ Scene/Beat อยู่ใน HTML comments และคงเดิมเมื่อย้ายลำดับ

Library เริ่มต้น: `%USERPROFILE%\Documents\Novel Maker` เพิ่ม Folder root จากหน้าแรกได้ ข้อมูลบัญชีและรายการ Project: `%LOCALAPPDATA%\NovelMaker` Credentials เข้ารหัสด้วย Windows DPAPI และไม่อยู่ใน Folder นิยาย สำรองทั้ง Folder รวม `.novel` เพื่อรักษาประวัติ ใช้ดิสก์ภายในเครื่อง; network/shared drive ยังไม่อยู่ในขอบเขตที่ตรวจรับ

## AI

- **OpenAI:** มี OAuth ผ่าน Continue with ChatGPT, ตรวจ state/PKCE/nonce/identity/scopes, เลือกบัญชี/โมเดล, stream ข้อเสนอ, หยุดงานและรับผลเป็นราย Beat ทดสอบด้วย token จำลองและ DPAPI จริงแล้ว แต่ยังไม่ได้ยืนยัน login/inference ด้วย Subscription จริง
- **Grok Build:** ตรวจพบ CLI และมี capability probe แต่ยังไม่เปิด generate เพราะยังพิสูจน์การจำกัด native tools/hooks ไม่ครบ การ login อย่างเดียวไม่ปลดข้อจำกัดนี้
- ตรวจ Context ได้ก่อนส่ง ประกอบด้วยกติกา Plot Outline Beat ข้างเคียงและ references ผล AI แยกจากต้นฉบับและรับไม่ได้เมื่อ source เปลี่ยน ไม่มีการเปลี่ยนไปใช้ paid API key อัตโนมัติ

## พัฒนาและตรวจสอบ

```powershell
.\Start-NovelMaker.ps1 -Dev
.\.local\tools\bun-windows-x64\bun.exe run check
.\.local\tools\bun-windows-x64\bun.exe test tests
.\.local\tools\bun-windows-x64\bun.exe run build
.\.local\tools\bun-windows-x64\bun.exe scripts/test-http.ts
```

Dev ใช้ 5173; Production ใช้ 4173 แบบ loopback เท่านั้น ปิด Production ก่อนรัน HTTP test ซึ่งใช้ port 4173 กับข้อมูลชั่วคราว อย่ารัน build ทับ dev server ระหว่างตรวจ UI ใช้ `NOVEL_DATA_DIR` และ `NOVEL_LIBRARY_DIR` แยกข้อมูลทดสอบจากงานจริง

## เปิดใช้จากนอกบ้านด้วย Cloudflare Tunnel

Novel Maker ยังรันบน Windows และใช้ Folder เดิม เครื่องต้องเปิดอยู่และแอปกับ Tunnel ต้องทำงานอยู่

1. ใน Cloudflare Zero Trust สร้าง **Self-hosted Access application** สำหรับ hostname ใหม่ทั้งโดเมนย่อย ตั้ง Allow เฉพาะอีเมลเจ้าของที่ได้รับอนุญาต จด Team name และ Application Audience (AUD)
2. สร้างไฟล์ `.local/cloudflare.env` ด้วยค่าจาก Access ค่าตัวอย่างด้านล่างต้องแทนด้วยข้อมูลของคุณ

   ```dotenv
   NOVEL_ACCESS_ORIGIN=https://novel.example.com
   NOVEL_ACCESS_TEAM=your-team
   NOVEL_ACCESS_AUDIENCE=your-64-character-audience-tag
   NOVEL_ACCESS_EMAIL=owner@example.com
   ```

3. รัน `.\Start-NovelMaker.ps1 -Remote` ใน PowerShell ที่เครื่องเก็บนิยาย
4. เพิ่ม Published application route ใน Tunnel เดิมสำหรับ hostname นั้น ตั้ง origin เป็น `http://127.0.0.1:4173` คง HTTP Host เป็น hostname ออนไลน์ เปิด **Protect with Access** แล้วใส่ Team และ AUD เดียวกัน
5. ตรวจจาก Browser ที่ยังไม่ล็อกอินว่าถูกส่งไปหน้า Access จากนั้นเข้าโดยใช้อีเมลที่อนุญาตและเปิดโปรเจกต์

แอปตรวจลายเซ็น อายุ token, issuer, AUD และอีเมลของ Cloudflare Access ทุกคำขอที่ใช้โครงงานจากระยะไกล การเพิ่ม Library root และตั้งค่าหรือเปลี่ยนบัญชี AI ทำจากหน้าที่เปิดในเครื่อง Windows เอกสารการตั้งค่าอ้างอิง [Cloudflare Access สำหรับเว็บที่โฮสต์เอง](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) และ [Protect with Access](https://developers.cloudflare.com/tunnel/reference/origin-parameters/#access)

[แบบออกแบบเดิม](docs/design/2026-11-08-local-novel-design.md) · [แผนปัจจุบัน](docs/implementation-plan.md) · [ผลตรวจรับ](docs/verification/acceptance.md)
