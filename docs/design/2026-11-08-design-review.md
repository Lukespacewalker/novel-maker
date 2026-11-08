# บันทึกการตรวจแบบ Novel Maker

วันที่ 8 พฤศจิกายน 2026

แบบที่ตรวจ: [Local Novel Design](2026-11-08-local-novel-design.md)

SHA256 ฉบับสุดท้าย: `2B634B08F5ED12C245689854CD9327554AFAEAC1A67E3113C063848D50B593B5`

ผู้จัดทำ: Root ผู้ตรวจ: design_builder_review ในอีก agent session ไม่ได้รับประวัติบทสนทนาเต็มและไม่ใช่ผู้เขียนแบบ ใช้ filesystem ร่วมกันแบบ read-only ไม่ใช่ isolated checkout การตรวจรอบสองมีบริบทจากข้อค้นพบของผู้ตรวจรอบแรก

ผลตรวจความพร้อมของแบบ: PASS หลังแก้สองประเด็นจากรอบแรก ได้แก่ marker/identity contract สำหรับ Outline และ Chapter และ exclusive OS lock เพื่อจำกัดผู้เขียน Project ข้าม Bun processes ผู้ตรวจยืนยัน hash ก่อนและหลังอ่านตรงกัน ไม่แก้ไฟล์

ผลนี้เป็นการตรวจแบบเพื่อวางแผนพัฒนา ไม่ใช่การยอมรับ implementation หรือหลักฐานว่า provider integration ใช้งานได้จริง

แบบจำลองหน้าจอทดสอบใน BrowserOS neo โดยใช้ข้อความตัวอย่างเท่านั้น:

- เปิดข้อเสนอจำลองโดยยังคงต้นฉบับเดิมได้
- รับข้อเสนอแล้วข้อความตัวอย่างเปลี่ยนได้
- ย้อนการรับข้อเสนอแล้วข้อความเดิมกลับมาได้
- แก้ข้อความระหว่างมีข้อเสนอแล้วปุ่มรับข้อเสนอถูก disable
- เปิด Markdown แล้วมี Beat markers และข้อความล่าสุด
- เปิดโหมดอ่านแล้วไม่แสดง textbox ของ editor
- เปลี่ยน preview iframe เป็น 390px แล้ว controls หลักยังอยู่ใน accessibility tree

ข้อจำกัด: การตรวจ 390px เป็น DOM/accessibility evidence ไม่ใช่ pixel inspection เครื่องมือ screenshot ไม่ตอบกลับในการลอง full-page และ viewport จึงหยุดการจับภาพ ยังไม่อ้างว่าตรวจภาพทุกขนาดหรือครบ keyboard/accessibility แล้ว แบบจำลองไม่ได้ใช้ Tiptap จริง ไม่เขียนไฟล์นิยาย และไม่เรียก OpenAI/Grok; Markdown ในแบบจำลองเป็น read-only preview

ก่อนรับ implementation ต้องทำ checks ในข้อ 10 ของแบบ รวมทั้ง subscription probe, filesystem safety, recovery, parser round trip, ภาษาไทย และการใช้หน้าจอจริงครบสถานะ
