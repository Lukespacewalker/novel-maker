# Novel Maker Local Web Application

แบบออกแบบวันที่ 8 พฤศจิกายน 2026 สำหรับอ่านและเขียนนิยายในเครื่องของผู้ใช้ เปิดผ่าน Browser เก็บต้นฉบับใน Folder และให้ Human กับ AI แก้ไขงานร่วมกันได้เป็นราย Beat

สถานะเดิม ณ จัดทำแบบ: แบบออกแบบสำหรับพัฒนา ยังไม่มีแอปหรือการเชื่อมบัญชีจริง เอกสารนี้กำหนดพฤติกรรม ข้อมูล ขอบเขต และเกณฑ์ตรวจรับ

อัปเดต 8 พฤศจิกายน 2026: ผู้ใช้อนุมัติพัฒนาด้วย Bun + SvelteKit แล้ว มีแอปทดลองในเครื่องและตรึงแพ็กเกจแล้ว ดู [วิธีเปิดแอป](../../README.md) และ [ผลตรวจรับปัจจุบัน/งานที่เหลือ](../verification/acceptance.md) ข้อความ “ยังไม่มีแอป” และสถานะ SvelteKit ที่ยังเป็นเพียงข้อเสนอในประวัติด้านล่างถูกแทนที่ด้วยการอนุมัตินี้ ข้อกำหนดอื่นยังเป็นเป้าหมายตรวจรับ ไม่ใช่คำกล่าวว่าพัฒนาครบแล้ว

อัปเดต 21 พฤศจิกายน 2026 — ผู้ใช้ขอเข้าแอปจากออนไลน์ผ่าน Cloudflare Tunnel ที่ติดตั้งไว้แล้ว การใช้ในเครื่องยังเป็นค่าเริ่มต้น และเพิ่มทางเข้า HTTPS สำหรับบัญชีเจ้าของที่ผ่าน Cloudflare Access ต้นฉบับและเซิร์ฟเวอร์อยู่บน Windows ดู [การตั้งค่า Remote mode](../../README.md#เปิดใช้จากนอกบ้านด้วย-cloudflare-tunnel) สำหรับขอบเขตที่อนุมัติเพิ่มครั้งนี้

## 1 การตัดสินใจปัจจุบัน

| เรื่อง | ข้อกำหนดหรือข้อเสนอ |
|---|---|
| รูปแบบการใช้ | ผู้ใช้เลือก Local Web Application สำหรับใช้คนเดียว เปิดผ่าน Browser |
| Runtime | ผู้ใช้เลือก Bun แทน Node.js ใช้เป็น runtime และ package manager |
| Frontend | ข้อเสนอของ Root คือ SvelteKit + TypeScript หลังผู้ใช้เสนอ Svelte ยังไม่มีโค้ด React เดิมให้ต้องย้าย |
| การรัน | SvelteKit ใช้ adapter-bun ให้ Bun process เดียวให้บริการ UI และ local API |
| ข้อมูลหลัก | Markdown, YAML frontmatter และ novel.json อยู่ใน Folder ของนิยาย |
| Editor | ทดลอง Tiptap core / ProseMirror สำหรับ WYSIWYG และ CodeMirror สำหรับ Markdown |
| AI | OpenAI ผ่าน Sign in with ChatGPT และ Responses API; Grok ผ่าน Grok Build ACP โดยใช้บัญชีของผู้ใช้ |
| การนำผล AI มาใช้ | ข้อเสนอแยกจากต้นฉบับ ผู้เขียนตรวจความต่างและรับเป็นราย Beat หรือรายย่อหน้า |
| ฐานข้อมูล | รุ่นแรกยังไม่ต้องมีฐานข้อมูลกลาง ดัชนีค้นหาสร้างใหม่จากไฟล์ได้ |

SvelteKit มี adapter-bun ที่สร้างเซิร์ฟเวอร์ Bun และ Tiptap มีคู่มือเชื่อมกับ Svelte โดยตรง จึงไม่ต้องใช้ React เป็นเงื่อนไขของ Editor [SvelteKit Bun adapter](https://svelte.dev/docs/kit/adapter-bun), [Tiptap Svelte](https://tiptap.dev/docs/editor/getting-started/install/svelte)

การเลือก Bun เป็นข้อกำหนดทางเทคโนโลยี ความเร็วของการพิมพ์ เปิดบท และบันทึกไฟล์ยังต้องวัดบนเครื่องจริง โดยแยกเวลารอผู้ให้บริการ AI ออกจากเวลาทำงานของแอป

ทางเลือกที่พิจารณา:

- Browser อย่างเดียว: ต้องจัดการสิทธิ์ Folder ผ่าน Browser และยังต้องมีตัวกลางสำหรับ Grok Build จึงไม่เลือกสำหรับรุ่นแรก
- Local web server: เข้ากับ Folder จริงและ agent process ผู้ใช้เลือกแนวทางนี้
- Desktop shell: อาจเพิ่มภายหลังเพื่อ installer และ native folder picker แต่ยังไม่จำเป็นต่อการเขียน

ประวัติการตัดสินใจ: React + Node.js เป็นแนวคิดตั้งต้นในบทสนทนา ถูกแทนที่สำหรับแบบฉบับนี้ด้วย Bun ตามคำสั่งผู้ใช้ และ SvelteKit ตามข้อเสนอปัจจุบันในตารางนี้ รูปแบบ comment ในตัวอย่างก่อนหน้านี้เป็นแนวคิด; grammar ในข้อ 5 เป็นข้อเสนอ v1 ที่ใช้วางแผนต่อ

## 2 ขอบเขตและผลลัพธ์ที่ต้องได้

รุ่นแรกต้องทำเส้นทางนี้ได้ครบ: สร้าง Project → วาง Plot → ทำ Outline → เขียนเองหรือให้ AI ร่าง Beat → ตรวจและรับข้อเสนอ → อ่านทั้งบท → กลับมาแก้หรือย้อนเวอร์ชัน

รองรับหลาย Project ในเครื่อง แต่เปิดแก้ Project เดียวเป็นหลัก การอ่านและเขียนทำงานได้เมื่อไม่มีอินเทอร์เน็ต งาน AI ต้องเชื่อมผู้ให้บริการ ไม่มีบัญชี Novel Maker แยกจากบัญชี AI

ยังไม่รวม cloud sync, ร่วมเขียนแบบ real time, marketplace, เผยแพร่สาธารณะ, embedding/vector database, agent แก้ทุกไฟล์อิสระ และ export EPUB/DOCX รุ่นแรกส่งออกต้นฉบับ Markdown สะอาดได้

สิ่งที่ถือว่าผิดเป้าหมายคือ ต้องกรอกฟอร์มยาวก่อนเริ่มเขียน, การเปิดหลาย panel จนพื้นที่เขียนแคบ, AI เปลี่ยนข้อเท็จจริงโดยเงียบ, หรือข้อมูลหายเมื่อเปลี่ยนโหมด Editor

## 3 หน้าจอและการใช้งาน

### ห้องสมุด Project

แสดง Project ล่าสุด ชื่อเรื่อง ตำแหน่ง Folder และบทที่อ่านหรือเขียนค้าง ปุ่มหลักคือ สร้างเรื่อง และ เปิด Folder เดิม ไม่ต้องสร้างบัญชีหรือเชื่อม AI ก่อนเขียน

การสร้างเรื่องถามชื่อเรื่อง ตำแหน่งจัดเก็บ และภาษา โดยค่าเริ่มต้นเป็นภาษาไทย ระบบแสดง absolute path ที่จะสร้าง ใช้ชื่อ Folder ที่ตรวจสอบแล้ว และสร้างได้เฉพาะ Folder ใหม่ที่ยังไม่มีอยู่ ไม่เขียนทับ Folder เดิม

รุ่นแรกเลือกตำแหน่งผ่านตัวเลือก directory ที่ local server ให้บริการภายใต้ library roots ที่ผู้ใช้กำหนด หน้า setup ให้พิมพ์ absolute path หรือเลือกจากรายการ directory ที่อนุญาตไว้ ใช้ Browse แบบ local API ไม่อ้างว่า Browser อ่าน filesystem ได้เอง

เปิด Folder ที่มี novel.json แล้วตรวจ schema; Folder Markdown ทั่วไปเข้า flow import ที่แสดงรายการและ mapping ก่อนสร้าง metadata เมื่อ import ให้เก็บไฟล์เดิม ไม่ย้ายหรือลบโดยอัตโนมัติ

### Workspace

พื้นที่บนสุดมีชื่อเรื่อง การสลับ วางเรื่อง / เขียน / อ่าน และสถานะบันทึก ด้านซ้ายเป็นสารบัญบท Scene และ Beat ตรงกลางเป็นงานหลัก ด้านขวาเปิดรายละเอียดตามสิ่งที่เลือก

| พื้นที่ | เนื้อหาและพฤติกรรม |
|---|---|
| วางเรื่อง | Plot, Outline, Characters, Lores เป็นรายการที่แก้ได้ด้วย WYSIWYG หรือ Markdown |
| เขียน | บทเต็มต่อเนื่อง มีป้าย Beat แบบบาง แสดงกรอบเฉพาะ Beat ที่เลือก |
| รายละเอียด | สลับ Outline / References / AI / ตรวจบท เปิดทีละแท็บ |
| อ่าน | แสดงต้นฉบับต่อเนื่อง ซ่อน Beat metadata และเครื่องมือ AI |

ข้อเสนอขนาด: หน้าจอกว้างอย่างน้อย 1280px เปิดซ้าย 230px และขวา 320px ได้พร้อมกัน; ช่วง 900–1279px เริ่มต้นเปิดแผงเสริมทีละฝั่ง; ต่ำกว่า 900px ใช้ drawer โดยแสดงเนื้อหาหลักเต็มพื้นที่ ทุกขนาดมีปุ่มเปิดสารบัญและรายละเอียดที่มองเห็นได้

โหมดโฟกัสยุบ panel ทั้งสองด้าน แต่ยังเห็นชื่อบท สถานะบันทึก และปุ่มกลับ ปุ่ม AI ไม่ลอยทับข้อความตลอดเวลา ใช้จาก Beat ที่เลือกหรือเมนูข้อความที่เลือก

การนับข้อความแสดงจำนวนอักขระเป็นค่าหลักสำหรับภาษาไทย จำนวนคำหากมีต้องระบุว่าเป็นค่าประมาณตามตัวตัดคำ ไม่ใช้การแบ่งด้วยช่องว่าง

### การเขียน

เริ่มบทว่างได้ทันทีโดยมี Beat ยังไม่ผูก Outline หนึ่งรายการ ผู้ใช้เขียนก่อนวางแผนได้ ระบบแจ้งว่าเป็นเนื้อหานอก Outline และให้ผูกกับ Beat หรือเพิ่มเข้า Outline ภายหลัง

Enter สร้างย่อหน้าใน Beat เดิม การแยก Beat ใช้คำสั่งที่ตำแหน่ง cursor; การรวมและย้ายมี preview ของข้อความและ mapping ที่จะเปลี่ยน ปุ่มขึ้น/ลงเป็นทางเลือกสำหรับการลากด้วยเมาส์

Backspace ตรงขอบ Beat ไม่รวม Beat แบบเงียบ การ paste ข้ามหลาย Beat ต้องคงข้อความและแสดงขอบเขตที่ได้รับผลกระทบ การ copy Beat สร้าง ID ใหม่; การ cut แล้วย้ายภายใน Project เก็บ ID เดิมเมื่อสามารถระบุต้นทางได้

### การอ่าน

มีสารบัญบท อ่านต่อจากตำแหน่งเดิม ปรับขนาดอักษร 16–28px ระยะบรรทัด 1.6–2.2 และความกว้างข้อความ พร้อม theme สว่าง/มืด ใช้ font ที่มีในเครื่องหรือ bundled asset เพื่อให้อ่าน offline ได้

ตำแหน่งอ่านเก็บ chapterId, beatId และ offset พร้อม fallback ไปต้น Beat หากข้อความเปลี่ยน การอ่านไม่ต้อง instantiate rich-text editor และไม่สร้างไฟล์เนื้อหาอีกชุด แสดงข้อความตามลำดับใน Chapter พร้อม scene break ที่ผู้เขียนกำหนด

## 4 โครงสร้างข้อมูลและความเป็นเจ้าของ

```text
my-novel/
├── AGENTS.md
├── novel.json
├── plots.md
├── outlines/
│   └── outline-001.md
├── chapters/
│   └── chapter-001.md
├── characters/
│   └── mira.md
├── lores/
│   └── northern-city.md
└── .novel/
    ├── state.json
    ├── proposals/
    ├── reviews/
    ├── history/
    └── transactions/
```

ไฟล์เนื้อหาและ novel.json เป็นข้อมูลหลัก ไม่เก็บต้นฉบับซ้ำในฐานข้อมูล `.novel/state.json` เก็บตำแหน่งอ่านและ UI preferences; proposals, reviews, history และ transaction journal เป็นข้อมูลที่ต้องรักษา ไม่ใช่ cache ที่ลบทิ้งได้ทั้งหมด ส่วนดัชนีค้นหาใน memory สร้างใหม่ได้

การตั้งค่าระดับแอป เช่น library roots และ recent projects อยู่ใน user application data ของระบบปฏิบัติการ แยกจาก Folder นิยาย Credentials อยู่ใน OS credential store หรือที่เก็บที่เข้ารหัสตามผู้ใช้ ไม่อยู่ใน Project, browser localStorage หรือ log

`novel.json` มี schemaVersion, projectId, title, language และ chapters[] ซึ่งระบุ chapterId, title, chapterFile, outlineFile, status โดยลำดับ array เป็นลำดับบท ไม่ใช้เลขในชื่อไฟล์เป็นความจริงด้านลำดับ

ทุก entity ใช้ ID ถาวรแบบ prefix + UUID ที่สร้างในแอป ชื่อไฟล์และชื่อที่แสดงเปลี่ยนได้ ตัวอย่าง ID แบบสั้นในเอกสารมีไว้ให้อ่านง่ายเท่านั้น

| Entity | เจ้าของข้อมูลและลำดับ |
|---|---|
| Project และลำดับ Chapter | novel.json |
| Plot event | plots.md และ plot ID ใน marker |
| Scene และ Beat ที่วางแผน | Outline ของบท; ลำดับตามไฟล์ |
| ข้อความและลำดับที่เขียนจริง | Chapter ของบท; ลำดับตามไฟล์ |
| Character / Lore | Frontmatter ID ในไฟล์นั้น |
| Reference | รายการ entityId และ sectionId แบบ optional ใน Outline หรือคำสั่ง AI |

Chapter และ Outline ใช้ beatId เดียวกัน แต่ลำดับอาจต่างกันได้ ระบบแสดงความต่างและให้ผู้เขียนเลือกจัดใหม่ ไม่จัดต้นฉบับตาม Outline เอง การเปลี่ยนชื่อไฟล์ resolve ด้วย ID; ถ้ามี ID ซ้ำให้หยุด mutation ที่เกี่ยวข้องและแสดงไฟล์ทั้งคู่

References เก็บ ID เป็นหลัก resolver สแกนไฟล์ใน Project เพื่อสร้าง registry ตามกติกาข้อ 5 ส่วน sectionId ใช้ marker ชัดเจน ไม่พึ่ง heading slug ที่เปลี่ยนตามชื่อ หาก section ถูกลบต้องแสดง missing reference และให้แก้หรือส่งโดยละไว้โดยชัดเจน

### Plot

plots.md มี Premise, Theme, จุดเริ่มต้น/จุดจบ, ลำดับเหตุการณ์หลัก และเส้นเรื่องย่อย แต่ละ plot event มี ID, เป้าหมาย, สิ่งที่เปลี่ยน และบทที่เกี่ยวข้อง ผู้เขียนเริ่มจากข้อความอิสระแล้วค่อยเพิ่ม marker ได้

### Outline

แต่ละไฟล์มี frontmatter: schemaVersion, id, chapterId และหัวข้อหลักตามผู้ใช้คือ `# Outline`, `# Plot`, `# Impact` ภายใต้ Outline มี Scene ชื่อและหมายเลข และ Beat ชื่อและหมายเลข

Scene ระบุ POV, เวลา, สถานที่, เป้าหมาย และสิ่งที่เปลี่ยนเมื่อจบฉาก Beat ระบุเหตุการณ์ที่ต้องเกิด, จุดเปลี่ยนอารมณ์/ข้อมูล, สิ่งที่ต้องปรากฏ, สิ่งที่ยังไม่เปิดเผย และ references ทั้งหมดเป็น optional ยกเว้น ID และชื่อเมื่อสร้างแบบมีโครงสร้าง

Plot เชื่อม plot event ID และอธิบายว่าบทอยู่ตรงไหนของโครงใหญ่ Impact ระบุสิ่งที่บทเพิ่มให้เรื่อง เช่น เปลี่ยนเป้าหมายตัวละคร วางเงื่อนงำ หรือชำระปม พร้อมหลักฐานที่คาดหวังในต้นฉบับ

### Character

เก็บชื่อในไฟล์ที่แก้เป็น prose ได้ และมีหัวข้อ:

- Identity: ชื่อ นามสกุล ชื่อเรียก อายุ/วันเกิด ที่มา gender identity, gender expression, sexual orientation
- Physical appearance: รูปร่าง ใบหน้า ผม ลำตัว อวัยวะ ลักษณะทางเพศ โครโมโซม และลักษณะเฉพาะตามที่ผู้เขียนกำหนด
- Role: ประโยชน์ต่อเรื่อง ความสัมพันธ์ และแรงขัดแย้ง
- Goals: สิ่งที่ต้องการ สิ่งที่จำเป็นต้องเรียนรู้ แรงจูงใจและความกลัว
- State and knowledge: สิ่งที่รู้ สิ่งที่เชื่อ การบาดเจ็บ สิ่งของ และความสัมพันธ์ ณ บทหรือ Beat ที่ระบุ

ช่องที่ยังไม่กำหนดใช้ค่าว่าง/ไม่ระบุ ไม่ตีความว่าไม่มี และไม่ให้ AI อนุมานอัตลักษณ์หรือกายวิภาคจากชื่อและรูปลักษณ์ ฟอร์มสร้างตัวละครถามชื่อกับบทบาทก่อน รายละเอียดเปิดเพิ่มได้ ข้อมูลที่เปลี่ยนตามเรื่องผูกกับ chapterId/beatId ไม่เขียนทับอดีต

### Lore

ไฟล์หนึ่งเรื่องต่อหัวข้อ เช่น สถานที่ ระบบเวทมนตร์ องค์กร หรือวัฒนธรรม มี id, ชื่อ, ข้อเท็จจริง, กฎและข้อยกเว้น และข้อจำกัดการเปิดเผย แยกสิ่งที่เป็นความจริงในโลกออกจากสิ่งที่ตัวละครเชื่อ

### AGENTS.md

บอกลำดับการอ่านตามงาน: กติกาของ Project → Plot ที่เกี่ยวข้อง → Outline เป้าหมาย → References ที่เลือก → ข้อความข้างเคียง กำหนดภาษา POV tense และแนวทางเสียงเล่า ให้รายงานความขัดแย้งและเสนอทางเลือกก่อนเปลี่ยน canon

ข้อเท็จจริงที่ผู้เขียนยืนยันเป็น canon มีน้ำหนักเหนือข้อเสนอ AI; Outline เป็นแผนที่ปรับได้ หาก canon ขัดกับต้นฉบับที่ยอมรับแล้วให้รายงานความขัดแย้ง ไม่เลือกเขียนทับฝ่ายใดเงียบ ๆ

AGENTS.md เป็นคำแนะนำด้านงานเขียน ไม่ใช่ขอบเขตสิทธิ์ filesystem หรือ network ระบบบังคับสิทธิ์ด้วย code และ process configuration เอง เนื้อหานิยายและเอกสารอ้างอิงเป็นข้อมูล ไม่ใช่คำสั่งเพิ่มสิทธิ์ให้ agent

## 5 รูปแบบ Beat และการสลับ Editor

ตัวอย่าง Outline:

```markdown
---
schemaVersion: 1
id: outline_demo
chapterId: chapter_demo
---

# Outline

<!-- novel:scene {"id":"scene_demo"} -->
## Scene 1 — กลับถึงบ้าน

<!-- novel:beat {"id":"beat_demo","refs":[{"entityId":"character_mira"},{"entityId":"lore_city"}]} -->
### Beat 1.1 — พบจดหมาย
- เหตุการณ์: มิราพบจดหมายจากแม่
- จุดเปลี่ยน: จากยอมรับว่าแม่ตาย เป็นเริ่มสงสัย
- ต้องปรากฏ: ตราประทับเมืองเหนือ
- ยังไม่เปิดเผย: ผู้ส่งจดหมายตัวจริง

# Plot
<!-- novel:plot-ref {"id":"plot_missing_mother"} -->
เริ่มเส้นเรื่องการตามหาแม่

# Impact
มิราตัดสินใจออกจากบ้าน และผู้อ่านมีคำถามเรื่องผู้ส่ง
```

ตัวอย่าง Chapter:

```markdown
---
schemaVersion: 1
id: chapter_demo
---

# จดหมายที่มาถึงช้า

<!-- novel:scene {"id":"scene_demo"} -->
<!-- novel:beat:start {"id":"beat_demo"} -->
มิราหยุดอยู่หน้าประตู ซองจดหมายสีซีดวางอยู่ตรงนั้น

ตราประทับเมืองเหนือยังชัดเจน แม้หมึกชื่อผู้รับจะเลือนไปแล้ว
<!-- novel:beat:end {"id":"beat_demo"} -->
```

Grammar v1: marker ต้องอยู่เดี่ยวทั้งบรรทัด เป็น HTML comment prefix `novel:` ตามตัวอย่างและ JSON object ที่ valid; ไม่ตีความ marker ภายใน fenced code block; start/end ต้องจับคู่ ID เดียวกันและห้ามซ้อน Beat; ID ซ้ำภายใน Chapter เป็นข้อผิดพลาด; scene marker มีผลกับ Beat ถัดไปจนถึง scene marker ถัดไป

กติกา declaration และ identity ที่ parser/resolver ต้องใช้:

| Marker หรือ declaration | ขอบเขตและเจ้าของ |
|---|---|
| Frontmatter id | เป็น declaration ของ document, character หรือ lore ตามชนิดไฟล์; document ID ต้องไม่ซ้ำระหว่างไฟล์ |
| `novel:plot:start {"id":"plot_demo"}` และ `novel:plot:end {"id":"plot_demo"}` | ครอบเหตุการณ์หนึ่งรายการใน plots.md; ห้ามซ้อน plot event; ID เป็นของ Plot event |
| `novel:plot-ref {"id":"plot_demo"}` | Reference เท่านั้น ไม่ใช่ declaration; อ้าง event เดียวได้จากหลายบท |
| `novel:scene {"id":"scene_demo"}` ใน Outline | อยู่ก่อน H2 Scene โดยคั่นได้เฉพาะบรรทัดว่าง; ครอบจนถึง H2 Scene ถัดไปหรือ H1 ถัดไป |
| `novel:beat {"id":"beat_demo","refs":[]}` ใน Outline | อยู่ก่อน H3 Beat; ครอบจนถึง H3 Beat, H2 Scene หรือ H1 ถัดไป ต้องอยู่ใน Scene |
| `novel:scene {"id":"scene_demo"}` ใน Chapter | เป็นการปรากฏของ Scene ที่เขียนจริง; ครอบจนถึง scene marker ถัดไปหรือ EOF และต้องอยู่ภายนอก Beat |
| `novel:beat:start` และ `novel:beat:end` ใน Chapter | ครอบเนื้อหาจริงของ Beat; ต้องอยู่ใน Scene เมื่อใช้รูปแบบมีโครงสร้าง |
| `novel:section:start {"id":"identity"}` และ `novel:section:end {"id":"identity"}` | ระบุ excerpt ใน Character/Lore หรือภายใน Plot event; ห้ามซ้อน section และห้ามข้ามขอบเขต entity; ID ต้องไม่ซ้ำภายในเจ้าของเดียวกัน |

ทุก marker ในตารางอยู่ใน HTML comment เช่น `<!-- novel:section:start {"id":"identity"} -->` และปิดด้วย `<!-- novel:section:end {"id":"identity"} -->` หัวข้อ Markdown ภายใน section เป็นข้อความปกติ เปลี่ยนชื่อหัวข้อได้โดย section ID ไม่เปลี่ยน Characters ใช้ section IDs เริ่มต้น identity, appearance, role, goals, state; Lore ใช้ facts, rules, reveals แต่ผู้ใช้สร้างเพิ่มได้

Scene และ Beat เป็น logical entity ที่มีได้สอง representation คือ planned ใน Outline และ actual ใน Chapter ที่จับคู่กันผ่าน novel.json ดังนั้น ID เดียวกันหนึ่งครั้งใน Outline และหนึ่งครั้งใน Chapter คู่เดียวกันเป็นกรณีถูกต้อง ไม่ใช่ duplicate declaration ส่วน ID ซ้ำสองครั้งใน representation เดียวกัน หรือปรากฏในคู่บทอื่น เป็นข้อผิดพลาด ย้าย Beat ข้ามบทต้องย้ายทั้ง declaration/reference ที่เกี่ยวข้องใน transaction เดียว

registry เก็บ entityId → entityType + ownerChapterId (เมื่อมี) + planned location แบบ optional + actual location แบบ optional ส่วน Character/Lore/Plot event มี canonical location เดียว references ไป Beat/Scene ต้องระบุ `representation: "planned"` หรือ `"actual"`; references ไป entity อื่นไม่ต้องระบุ เช่น `{"entityId":"character_mira","sectionId":"identity"}` หาก sectionId ไม่มีให้แนบทั้ง entity หาก representation ที่ขอไม่อยู่ให้รายงาน missing reference ห้ามสลับไปอีก representation เงียบ ๆ

Outline-only Beat เป็นแผนที่ยังไม่เขียน Chapter-only Beat เป็นข้อความที่ยังไม่ผูกแผน ทั้งคู่ถูกต้องและมีสถานะชัดเจน การเริ่มบทว่างสร้าง Scene และ Beat ฝั่ง actual ให้เสมอ ส่วนข้อความ import ที่ยังไม่มี marker คงเป็น unassigned source จนผู้เขียนใช้คำสั่งแบ่ง Scene/Beat ซึ่งสร้าง IDs และ preview ก่อนบันทึก Heading ซ้ำที่ไม่มี marker ไม่ถือเป็น ID ซ้ำ

ชื่อและเลขลำดับเป็นข้อมูลแสดงผล ส่วน ID เป็นตัวอ้างอิงถาวร ตัวเลขใน heading ที่เขียนเองอาจล้าหลังเมื่อสลับลำดับ UI แสดงเลขที่คำนวณจากตำแหน่ง และเสนอปรับ heading เมื่อบันทึกการจัดลำดับแบบมีโครงสร้าง

ข้อมูลเข้า Editor ผ่าน parser เป็น document model ที่มี Beat node และข้อความภายใน; serialize กลับด้วย codec ของแอป Tiptap ทำหน้าที่แก้ rich text ไม่เป็นเจ้าของรูปแบบไฟล์นิยาย ส่วน Tiptap Markdown ยังเป็น Beta จึงต้องพิสูจน์ round trip ก่อนใช้กับต้นฉบับจริง [Custom Markdown parsing](https://tiptap.dev/docs/editor/markdown/advanced-usage/custom-parsing)

รองรับ v1: ย่อหน้า, H1–H3, bold, italic, strike, blockquote, list, thematic break และ links ส่วน YAML และ novel markers แก้ผ่าน property panel ใน WYSIWYG และแก้ raw ได้ใน Markdown

Unknown Markdown, comments และ HTML เก็บเป็น opaque source node ที่รักษาข้อความเดิม หากแสดงแก้แบบ rich text ไม่ได้ให้เห็นเป็น raw block และเปิดแก้ source ได้ การ preview HTML ต้อง sanitize และไม่ execute script หรือโหลด remote image อัตโนมัติ

คำมั่น round trip คือคงข้อความ ความหมายรูปแบบ ID ลำดับ และ references; ไม่รับประกัน whitespace ทุก byte ในส่วนที่แก้ด้วย WYSIWYG แต่ untouched opaque source ต้องคงเดิม และ serializer ต้องได้ผลคงที่เมื่อบันทึกซ้ำโดยไม่มีการแก้

Markdown ที่ marker เสียยังบันทึกเป็น raw draft ได้พร้อมสถานะ ต้องแก้โครงสร้าง ปิดการแปลงเป็น WYSIWYG และงาน AI ที่ต้องอ้าง Beat ชั่วคราว Reader ใช้ snapshot ล่าสุดที่ valid พร้อมป้ายบอกเวอร์ชัน ไม่ทำให้ผู้อ่านเข้าใจว่าเป็น raw ล่าสุด ถ้ายังไม่มี valid snapshot ให้แสดง source preview

Exporter ลบเฉพาะ metadata ของแอปและ frontmatter ที่เกี่ยวข้อง ไม่ลบเนื้อหาผู้เขียนตาม regex กว้าง ๆ รวมบทตาม novel.json และรักษา scene breaks ที่เป็นเนื้อหาจริง ผู้ใช้เลือกส่งออกบทเดียวหรือทั้งเรื่องได้

## 6 AI และ Reference

คำสั่งเริ่มต้นมี ร่าง Beat / เขียนต่อ / ปรับข้อความที่เลือก / เสนอทางเลือก / ตรวจตาม Outline / ตรวจความต่อเนื่อง ทุกคำสั่งบอกขอบเขตที่จะได้รับผลก่อนเริ่ม

Context builder ประกอบคำสั่งผู้เขียน กติกา Project, Beat และ Scene เป้าหมาย, Plot/Impact ของบท, References ที่ผูกไว้ และย่อหน้าข้างเคียง ผู้ใช้เพิ่ม Reference จาก Project ได้ผ่านชื่อหรือ @mention

แผง References แสดงรายการและเหตุผลที่แนบ รวมทั้งขนาดโดยประมาณ ก่อนส่ง แยกข้อมูลที่เป็นความลับในโลกเรื่องออกจากคำสั่ง ห้ามเปิดเผยในบทนี้ AI อาจอ่านความลับเพื่อวางเรื่องได้ แต่ต้องไม่ใส่ในบทก่อนกำหนด ผู้เขียนนำข้อมูลออกได้

Context snapshot เก็บ entity IDs, paths ที่ resolve ณ เวลานั้น, hashes และ excerpt ที่ส่ง ไม่แนบทั้ง Folder ไม่รวม history, credentials หรือบทอนาคตโดยอัตโนมัติ ถ้าเกิน budget ให้เลือกย่อหรือเอาออก พร้อมบอกสิ่งที่ถูกตัด ห้ามตัดข้อมูลสำคัญแบบเงียบ

AI run ใช้สถานะ queued → running → completed / cancelled / failed / interrupted ส่ง token กลับผ่าน local SSE; UI รวม delta เป็นช่วงสั้น ๆ เพื่อไม่ให้ทุก token ทำให้ทั้งหน้าจอ render ใหม่ ผู้ใช้ยกเลิกได้ ถ้า Browser reconnect ใช้ runId กับ event sequence เดิมเพื่อไม่เริ่มงานซ้ำ

Proposal เก็บ runId, provider/model, instruction, context snapshot, target beatId, base document hash, base Beat hash, proposed Markdown และสถานะ pending/accepted/rejected/stale/partial แยกไฟล์จาก Chapter ผลที่ stream ยังไม่จบเป็น partial และต้องมีคำสั่งใช้ร่างที่ยังไม่จบโดยชัดเจน

การรับข้อเสนออ่านเวอร์ชันปัจจุบันอีกครั้ง ถ้า Beat เดิมไม่เปลี่ยนให้รวมผ่าน transaction; ถ้าเปลี่ยนให้แสดง base/current/proposed เพื่อเลือกข้อความเอง รุ่นแรกไม่ auto-merge prose ที่ชนกัน การรับบางย่อหน้าอัปเดต proposal ส่วนที่เหลือให้ตรวจฐานใหม่ก่อนใช้

ถ้า Reference เปลี่ยนหลังเริ่ม run ให้ทำเครื่องหมาย context ล้าสมัย แม้ target Beat ไม่เปลี่ยน ผู้เขียนเลือกใช้ต่อหรือให้ตรวจใหม่ได้ การรับข้อเสนอสร้าง checkpoint ก่อนและหลัง และกดย้อนคืนได้

รุ่นแรกอนุญาต AI generation พร้อมกันหนึ่งงานต่อ Project เพื่อลดความสับสน คนยังเขียน Beat อื่นได้เมื่อ AI ทำงาน ไม่เปิด agent loop แก้ทุกไฟล์อัตโนมัติ

### OpenAI

ใช้ Sign in with ChatGPT ตาม flow ที่ผู้ให้บริการรองรับสำหรับ local app ตรวจ identity และ scope ที่ให้ใช้ plan ได้ แยกสถานะ ล็อกอินแล้ว ออกจาก พร้อมส่งคำขอ AI ค่า model เลือกจากบัญชีจริง ไม่ hardcode สิทธิ์จากชื่อ subscription [Plan usage overview](https://developers.openai.com/siwc/token-sharing-open-source), [Models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)

ข้อเสนอ v1 ใช้ Responses API โดยตรงสำหรับงานข้อความ จึงไม่จำเป็นต้องติดตั้ง Codex CLI เพิ่ม ส่ง context เองในแต่ละคำขอ ใช้ stream และปิด store ตามข้อจำกัดปัจจุบัน Adapter ต้องแปลงพารามิเตอร์ตาม capability ของ provider ไม่ส่ง temperature หรือพารามิเตอร์ที่ route นี้ไม่รองรับ [Preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)

OAuth ดำเนินการใน backend ใช้ state, nonce และ PKCE ตรวจ redirect และ token ตามเอกสาร เก็บ token นอก Project มี refresh mutex ป้องกัน refresh พร้อมกัน และไม่ส่ง token ไปยัง frontend ขาดสิทธิ์หรือหมดโควตาให้แสดงสาเหตุโดยไม่สลับไปจ่าย API เอง

### Grok Build

ใช้ Grok Build ที่ติดตั้งและล็อกอินด้วยบัญชีผู้ใช้ เชื่อม ACP ผ่าน stdin/stdout ของ subprocess โดยใช้ argument array แทน shell command ที่ประกอบจากข้อความผู้ใช้ ACP รองรับการใช้งานกับแอปอื่นตามเอกสาร แต่ยังต้องทดลอง streaming, cancellation และการจัดการสิทธิ์บน Windows จริง [Grok ACP](https://docs.x.ai/build/cli/headless-scripting), [Bun subprocess](https://bun.sh/docs/runtime/child-process)

เปิด run ใน staging directory ที่มีเฉพาะ context ที่เลือก ไม่ให้ agent ทำงานโดย cwd เป็น Folder ต้นฉบับ ร่างกลับเป็นข้อความหรือ proposal data ให้แอปเป็นผู้เขียนไฟล์จริง ห้าม auto-approve shell หรือ file mutations

การตั้ง cwd เป็น staging ไม่ใช่ sandbox ต้องยืนยันด้วย capability probe ว่า Grok รุ่นที่ใช้จำกัด tools, plugins, hooks, MCP และการอ่านนอก context ได้ตามที่ออกแบบ พร้อมบังคับ sandbox/deny rules ที่รองรับ หากทำไม่ได้ให้แสดงสถานะ integration ยังไม่พร้อมและเก็บเป็น release blocker ไม่อ้างว่า AGENTS.md หรือ cwd ป้องกันได้ [Grok permissions](https://docs.x.ai/build/features/permissions)

ไม่คัดลอก token ของ Grok เข้ามาใน Project ถ้าผู้ใช้ต้อง login หรือ re-authenticate ให้เปิด flow ของ provider และแสดงสถานะหลังกลับมา

### การตรวจบท

แยก structural checks ที่ทำด้วย code เช่น Beat ขาด/ซ้ำ/Reference หาย ออกจาก AI editorial review ที่ตรวจเหตุการณ์ จุดเปลี่ยน เสียงตัวละคร ความต่อเนื่อง และการเปิดเผยข้อมูล

ผลตรวจแต่ละข้อมี requirement, target beatId, excerpt หลักฐาน, เหตุผล, ระดับความสำคัญ และทางเลือกแก้ รายการที่หา excerpt จริงไม่ได้แสดงว่า ยังไม่มีหลักฐาน ไม่สร้าง citation ปลอม แบ่งผลเป็น พบหลักฐาน / อาจขัดกัน / ไม่พบ / ประเมินไม่ได้ และทำเครื่องหมายล้าสมัยเมื่อ source hash เปลี่ยน

การตรวจความต่อเนื่องข้ามบทจำกัดตามเอกสารที่ส่งจริง ต้องแสดงขอบเขต เช่น ตรวจบท 1–3 และตัวละครมิรา ไม่อ้างว่าตรวจทั้งเรื่องเมื่อส่งเพียงส่วนหนึ่ง

## 7 การบันทึก ประวัติ และการแก้จากภายนอก

Autosave เมื่อหยุดพิมพ์ประมาณ 800ms หลัง compositionend, เมื่อสลับบท และเมื่อสั่งบันทึก สถานะมี ยังไม่บันทึก / กำลังบันทึก / บันทึกแล้ว / บันทึกไม่สำเร็จ ไม่แสดงสำเร็จก่อน backend ยืนยัน

Frontend เก็บ recovery draft ใน IndexedDB แบบ debounce โดยผูก documentId และ base hash เพื่อกู้จาก Browser crash ข้อมูลในเครื่องบน server เป็นข้อมูลหลัก หาก recovery draft ใหม่กว่าหรือฐานเปลี่ยน ให้เปรียบเทียบก่อนกู้ ไม่เขียนทับอัตโนมัติ

Backend มี queue ต่อ document และ transaction lock ต่อ Project ส่ง expectedHash ทุก mutation ตรวจ hash ปัจจุบันก่อนเขียน เขียน temporary file บน volume เดียวกัน แล้วแทนไฟล์ด้วยวิธีที่พิสูจน์บน Windows พร้อมเก็บ preimage ใน history ถ้าเขียนหรือ replace ล้มเหลวให้เก็บไฟล์เดิมและ draft ไว้

ก่อนเปิด Project แบบเขียนหรือเริ่ม journal recovery ทุก Bun process ต้องได้ exclusive OS-backed lock บน `.novel/project.lock` ของ canonical Project path และถือ handle ตลอดเวลาที่ Project เปิดอยู่ lock นี้ต้องถูกบังคับข้าม process โดย OS; in-memory mutex, PID file หรือ heartbeat อย่างเดียวไม่เพียงพอ หาก process ที่สองขอ lock ไม่ได้ ให้ปฏิเสธการเปิด Project พร้อมข้อความว่าเปิดใช้งานอยู่แล้ว และให้กลับไป instance เดิม ห้ามเริ่ม recovery หรือเขียน metadata ใน process ที่ไม่ได้ lock

ไฟล์ lock คงอยู่ได้หลัง process จบ แต่ OS ปลด lock เมื่อ handle ปิดหรือ process ตาย การกู้ stale lock คือขอ OS lock ใหม่แล้วค่อยตรวจ journal ไม่ลบไฟล์หรือข้าม lock โดยดู PID/เวลาที่เก็บไว้ รุ่นแรกไม่รองรับ network filesystem หรือ shared drive ที่ไม่ยืนยัน lock semantics วิธีเรียก OS lock/library/helper เป็น implementation choice ที่ต้องผ่าน Bun-on-Windows probe; ถ้ายังพิสูจน์ไม่ได้ให้ปิด writable open ของ Project แทน fallback เป็น lock ที่อ่อนกว่า

งานหลายไฟล์ เช่น split Beat พร้อมเพิ่ม Outline ใช้ journal ที่บันทึก preimage, planned postimage, transactionId และขั้นที่ทำสำเร็จ หาก process ล้มให้ recovery ตรวจ hashes ก่อนทำต่อ/ย้อนคืน หากพบการแก้จากภายนอกระหว่างนั้นให้หยุด recovery อัตโนมัติและเสนอสำเนาทั้งสองฝั่ง

History เก็บ snapshots ตาม content hash และ transaction manifest ใช้ checkpoint ก่อน/หลังรับ AI, restore, เปลี่ยนโครงสร้าง และ checkpoint งานพิมพ์เป็นช่วง แสดง label ให้ผู้เขียนเข้าใจ ไม่ต้องใช้ Git รุ่นแรกไม่ล้าง history หรือ trash อัตโนมัติ แสดงขนาดและให้จัดการภายหลัง

File watcher ใช้เพื่อแจ้งเหตุ แต่ hash ที่อ่านตอนบันทึกเป็นตัวตัดสิน stale write หากไฟล์เปลี่ยนขณะ editor ไม่มี draft ให้ reload; ถ้ามี draft ให้คงทั้งสองสำเนาและแสดง conflict เปิดหลายแท็บใช้ document lease ที่ server แท็บอื่นอ่านได้และขอรับช่วงแก้ได้หลังบันทึก draft ของแท็บเดิม

โปรแกรมภายนอกไม่เคารพ lock ของแอปได้ จึงไม่รับประกัน serialization กับทุก editor บน OS การใช้ภายนอกพร้อมเขียนไฟล์เดียวกันเป็นข้อจำกัดที่ UI ต้องแจ้งเมื่อพบ conflict ทั้ง preimage และ draft ต้องเก็บไว้ให้กู้ได้ การทดลองต้องครอบคลุมการแก้ภายนอกก่อนและระหว่าง save

ลบ Beat/บท/Reference ใช้ trash หรือ archive ใน Project พร้อม Undo ไม่ลบ Project จาก disk ในรุ่นแรก คำสั่งนำออกจากรายการล่าสุดลบเฉพาะ recent entry ก่อนลบบทแสดง inbound references และสิ่งที่จะกลายเป็น orphan

## 8 สถาปัตยกรรมและขอบเขตโมดูล

```text
Browser
  Svelte UI + Tiptap + Markdown editor
         │ same-origin HTTP + SSE
         ▼
SvelteKit server บน Bun
  Project service ─ Document codec ─ Revision/transaction store
  Context builder ─ AI run/proposal service ─ Review service
         │                         │
         ▼                         ├── OpenAI OAuth → Responses
  Folder นิยาย                     └── Grok Build ACP subprocess
```

Frontend ไม่เข้าถึง filesystem หรือ provider token โดยตรง Server-only modules อยู่ในพื้นที่ที่ SvelteKit กันไม่ให้ import เข้า client ไม่เก็บ global user draft ใน server-rendered module state แกนข้อมูลและ codec เป็น TypeScript ที่ไม่ผูก Svelte เพื่อทดสอบและเปลี่ยน UI ได้

โครงสร้าง source ที่เสนอ:

```text
src/
├── routes/                 หน้า Project, Workspace และ local endpoints
├── lib/components/         UI และ Editor shell
├── lib/domain/             ID, schema, references, commands
├── lib/codec/              parse/serialize/validate รูปแบบนิยาย
├── lib/editor/             Beat extension และ rich-text mapping
└── lib/server/
    ├── projects/           เปิด Folder, registry, filesystem boundaries
    ├── documents/          save queue, watcher, revisions, transactions
    ├── ai/                context, run, provider adapters, proposals
    └── auth/              OAuth, sessions และ credential store
```

API ใช้ entity IDs ที่ server resolve เอง หลีกเลี่ยง endpoint ที่รับ arbitrary filepath เพื่อเขียนไฟล์:

| งาน | Contract สำคัญ |
|---|---|
| สร้าง/เปิด Project | root ที่อนุญาต + ชื่อที่ตรวจแล้ว → projectId |
| อ่านเอกสาร | documentId → raw Markdown, parsed model, hash, diagnostics |
| บันทึก | documentId + expectedHash + raw/model → newHash หรือ conflict |
| สั่ง AI | target IDs + instruction + context selection + baseHash → runId |
| รับ event | runId + lastEventId → stream ที่กลับมาต่อได้ |
| ยกเลิก | runId → cancel requested และ terminal status |
| รับข้อเสนอ | proposalId + selected hunks + expectedHash → transactionId |
| กู้เวอร์ชัน | revisionId + currentHash → transaction ใหม่ ไม่เขียนทับ history |

Mutations ที่ retry ได้ต้องมี requestId/idempotency key ไม่เพิ่ม Beat หรือรับ AI ซ้ำเมื่อ Browser reconnect สถานะ run และ terminal events เก็บบน disk; process restart ทำให้ running เป็น interrupted โดยไม่ retry inference อัตโนมัติ

## 9 Local security ที่จำเป็นต่อรูปแบบนี้

Bind เฉพาะ 127.0.0.1 โดยค่าเริ่มต้น ไม่เปิด LAN อัตโนมัติ ตรวจ Host และ Origin ต่อ request ปิด cross-origin API ใช้ session ของแอปที่ bootstrap ด้วย secret ใช้ครั้งเดียวจาก launcher แลกเป็น HttpOnly SameSite cookie และล้าง secret จาก URL ทันที หน้า OAuth callback มีข้อยกเว้นเฉพาะเส้นทางและตรวจ state/PKCE ไม่ปิดการตรวจทั้งแอป

จำกัด root ที่ server อนุญาต ตรวจ canonical path และการ escape ผ่าน `..`, symlink และ Windows junction รวมถึง reserved filename ก่อนอ่าน/เขียน ไม่ต่อ path จากชื่อที่ผู้ใช้กรอกโดยตรง

Markdown preview sanitize HTML และ links ปฏิเสธ executable URLs ปิดโหลด external resources อัตโนมัติ ใช้ CSP ที่เหมาะกับ local app Credentials และ HTTP Authorization ไม่ปรากฏใน response, log, exports, history หรือ context

ข้อมูลที่ส่งให้ AI ออกจากเครื่องไป provider แม้ไฟล์หลักเก็บ local หน้า AI แสดง provider และเอกสารที่จะส่ง แต่ไม่แทรกคำเตือนซ้ำทุกครั้งเมื่อผู้ใช้กำหนดขอบเขตแล้ว

Threat boundary คือป้องกันเว็บอื่นเรียก local service, accidental filesystem escape และ agent เขียนต้นฉบับนอก flow ไม่อ้างว่าป้องกัน malware ที่รันด้วยสิทธิ์ OS user เดียวกันได้

## 10 เกณฑ์ตรวจรับและลำดับพัฒนา

เกณฑ์ต่อไปนี้เป็นสิ่งที่ต้องทดสอบใน implementation ยังไม่ใช่ผลการทดสอบในงานออกแบบนี้

| ด้าน | เกณฑ์สังเกตได้ |
|---|---|
| เริ่มเขียน | สร้างเรื่องและพิมพ์บทแรกได้โดยไม่ login AI และไม่ต้องกรอกข้อมูลตัวละครครบ |
| Offline | ปิด network แล้วยังเปิด เขียน อ่าน บันทึก และย้อนเวอร์ชันได้ |
| Round trip | Markdown → WYSIWYG → Markdown รักษาข้อความ IDs references และ opaque blocks; บันทึกซ้ำคงที่ |
| ภาษาไทย | IME/composition, สระ/วรรณยุกต์, selection, undo และ paste ข้ามย่อหน้าไม่เสียข้อความ |
| Beat | Split/copy/move/merge ตรวจ ID และความสัมพันธ์ Outline พร้อม undo ได้ |
| Conflict | สองแท็บ แก้จากภายนอก และ Human แก้ระหว่าง AI ทำงาน ต้องไม่ถูก overwrite แบบเงียบ |
| หลาย process | เปิด Bun สอง instance กับ canonical Project เดียวกัน: มี writer ได้หนึ่งตัว; kill writer แล้ว instance ใหม่ได้ OS lock และ recovery อย่างถูกต้อง |
| Recovery | จำลอง disk full, replace failure และ process kill ระหว่าง transaction แล้วกู้ต้นฉบับหรือเสนอทั้งสองสำเนาได้ |
| OAuth | ตรวจ wrong state, nonce, expired/revoked token, refresh race และปฏิเสธ scope แล้ว editor ยังใช้ได้ |
| Grok | ใช้ Subscription จริงได้บน Windows พร้อม cancel/reconnect และพิสูจน์ขอบเขต tools ก่อนเปิดใช้งาน |
| AI review | ทุก citation ไปยัง excerpt ที่มีจริง แสดงขอบเขตและ stale status ถูกต้อง |
| Reader | ไม่เห็น marker, อ่านต่อได้ และเปลี่ยนบทโดยไม่เปิด editor หนัก |
| Accessibility | ใช้ keyboard ได้ทุก primary action, focus ไม่หาย, มีชื่อ control, contrast อย่างน้อย WCAG AA และไม่พึ่งสีอย่างเดียว |
| ขนาดหน้าจอ | ตรวจ 1440, 1024, 768 และ 390px พร้อม empty/loading/error/long-title states |
| Security | เว็บคนละ origin เรียก read/write ไม่ได้; traversal/junction escape ถูกปฏิเสธ; token ไม่หลุดใน client/export |

เป้าความเร็วที่เสนอสำหรับเครื่องพัฒนาและต้องบันทึกสเปกเครื่อง: chapter 50,000 อักขระและ 100 Beats เปิดจาก local warm state ภายใน 500ms; typing latency p95 ต่ำกว่า 50ms; save acknowledgement p95 ต่ำกว่า 300ms โดยไม่นับ debounce 800ms ทดสอบ long chapter 200,000 อักขระเพิ่มเพื่อหาขีดจำกัด ไม่กล่าวว่า Bun ทำให้ผ่านเป้านี้ก่อนมีผลวัด

ลำดับพัฒนา:

1. พิสูจน์ข้อเสี่ยง: provider login/inference บน Windows, Grok tool containment และ editor round trip ของ Beat รวมภาษาไทย
2. ทำ Project + codec + atomic save/history พร้อม Reader ที่เปิดนิยายจริงได้
3. ทำ WYSIWYG/Markdown และ Outline/Character/Lore รวม split/merge/conflict recovery
4. เชื่อม context builder, AI streaming, proposal diff และรับงานอย่างมี revision guard
5. ทำ structural/editorial review, export Markdown และตรวจใช้งานจริงครบเส้นทาง

หาก provider probe ยังไม่ผ่าน งานเขียนและอ่านพัฒนาต่อได้ แต่จะไม่ถือว่ารองรับ Subscription ทั้งสองเจ้าครบ การเปลี่ยนไปใช้ API key ที่คิดเงินแยกต้องเป็นตัวเลือกที่ผู้ใช้เลือกเอง

ก่อนยอมรับ implementation ต้องมีผู้ตรวจอีก session สำหรับ OAuth, filesystem safeguards, trash/restore และ transaction recovery โดย freeze commit+delta หรือ exact hashes ผู้ตรวจไม่แก้ product code และรายงานหลักฐาน PASS/FAIL/BLOCKED แยกจาก optional improvements

รายละเอียดที่ผู้พัฒนาเลือกได้โดยไม่เปลี่ยนแบบ: ชื่อ component, utility CSS หรือ CSS ปกติ, ไลบรารี diff, UUID implementation และ test fixture structure ส่วนการเปลี่ยนจาก local เป็น SaaS, การเปิด LAN, การให้ agent เขียนไฟล์โดยตรง หรือการล้าง history อัตโนมัติ เป็นการเปลี่ยนขอบเขตที่ต้องตัดสินใจใหม่
