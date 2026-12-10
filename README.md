# LinkSpace Professional — GitHub Pages edition

หน้าเว็บ LinkSpace สำหรับ GitHub Pages พร้อม API Gateway ที่ใช้ Cloudflare Workers และ Google Apps Script เป็น Backend โดยยังคงใช้ Google Sheets เดิม

## สถานะ
- [x] สร้างหน้าเว็บใหม่พร้อมหน้าจอ Admin/User และฟีเจอร์ค้นหา รายการโปรด ใช้งานล่าสุด โหมดมืด และสำรอง/นำเข้าข้อมูล
- [x] เตรียม Apps Script API แบบตรวจ shared secret ก่อนอ่านหรือแก้ไขข้อมูล
- [x] เตรียม Cloudflare Worker สำหรับ Admin session, role validation และเชื่อมต่อ Apps Script
- [x] เพิ่ม GitHub Actions workflow สำหรับเผยแพร่ GitHub Pages
- [x] เปิด GitHub Pages และเผยแพร่เว็บไซต์สำเร็จ
- [x] Deploy Cloudflare Worker ชื่อ `linkspace-api` และเปิด workers.dev แล้ว
- [ ] ผู้ดูแลต้องตั้งค่า Apps Script API และ Worker Secrets ก่อนอ่าน/เขียนข้อมูลจริง

## 1. GitHub Pages (เผยแพร่แล้ว)
Source ตั้งเป็น **GitHub Actions** และ workflow `Deploy static content to Pages` เคยเผยแพร่สำเร็จแล้ว

URL เว็บไซต์: https://sudcharee-max.github.io/LinkSpace-Website/

หากมีการเปลี่ยนไฟล์ใน Repository ให้ตรวจผลในแท็บ Actions; ถ้าการ Deploy ครั้งใดล้มเหลว ให้เปิด Workflow แล้วกด Re-run failed jobs ได้

## 2. ตั้งค่า Google Apps Script API
> อย่าแก้ไขหรืออัปเดต Deployment เดิมที่ให้บริการ LinkSpace รุ่นเก่าในขั้นตอนทดสอบนี้ ให้สร้าง Deployment ใหม่สำหรับ API เพื่อให้ระบบเดิมยังใช้งานได้

1. เปิดโปรเจกต์ Apps Script ที่ผูกกับ Google Sheets เดิม
2. สำรองโค้ดเดิมไว้ก่อน แล้วนำเนื้อหาใน `apps-script/Code.gs` ไปแทนที่ไฟล์ `Code.gs` ในโปรเจกต์ (ไฟล์ HTML เดิมอาจคงไว้ได้ แต่ API ใหม่นี้ไม่ได้ใช้ HtmlService)
3. ไปที่ Project Settings > Script Properties แล้วเพิ่ม `LINKSPACE_API_SECRET` เป็นค่าแบบสุ่มยาวอย่างน้อย 32 ตัวอักษร
4. Deploy > New deployment > Select type: Web app
5. Execute as: **Me**; Who has access: **Anyone**
6. กด Deploy และคัดลอก URL ของ Deployment ใหม่ไว้ใช้เป็น `GAS_URL`

คำขอที่ไม่มี shared secret ที่ถูกต้องจะไม่ได้รับข้อมูลและไม่สามารถแก้ไข Google Sheets ได้

## 3. ตั้งค่า Cloudflare Worker (สร้างและ Deploy แล้ว)
Worker `linkspace-api` ถูกสร้างและ Deploy แล้ว และเปิด workers.dev subdomain แล้ว ไม่ต้องสร้าง Worker ใหม่

URL API: `https://linkspace-api.sudcharee.workers.dev`

เข้า Cloudflare Dashboard > Workers & Pages > `linkspace-api` > Settings > Variables and Secrets แล้วเพิ่มรายการต่อไปนี้เป็น **Secrets** (ไม่ใช่ GitHub variables):

| ชื่อ | ค่า |
|---|---|
| `ADMIN_USERNAME` | ตั้งชื่อผู้ใช้ Admin ใหม่ (เพิ่มเป็น Secret) |
| `ADMIN_PASSWORD` | รหัสผ่าน Admin ใหม่ (เพิ่มเป็น Secret) |
| `SESSION_SECRET` | ค่าสุ่มใหม่อย่างน้อย 32 bytes (Secret) |
| `GAS_API_SECRET` | ค่าสุ่มใหม่สำหรับ API (Secret) ต้องตรงกับ `LINKSPACE_API_SECRET` ใน Apps Script ทุกตัวอักษร |
| `GAS_URL` | URL ของ Apps Script API Deployment ใหม่ — ค่า URL ที่ส่งล่าสุดถูกใส่ไว้แล้วเป็น Variable ปกติ ไม่ต้องสร้างซ้ำ |

หลังเพิ่มหรือเปลี่ยน Secrets ให้กด Save and Deploy เพื่อให้ Worker ใช้ค่าใหม่

อย่าส่งรหัสผ่านหรือค่า Secret ผ่านแชท และห้ามบันทึกลงในไฟล์ของ Repository สาธารณะ ห้ามใช้ค่ารหัสผ่าน/Secret เดิมที่เคยบันทึกเป็น plain_text ซ้ำ

## 4. ตรวจสอบการเชื่อมต่อ
- เปิด `https://linkspace-api.sudcharee.workers.dev/health` ควรเห็นสถานะ online
- ขณะนี้ `/health` พร้อมใช้งาน แต่ `/api/data` และ `/api/login` จะยังไม่ทำงานจนกว่าจะตั้งค่า Apps Script Deployment ใหม่และ Worker Secrets ครบ
- เปิดเว็บไซต์ GitHub Pages แล้วควรเห็นข้อมูลจาก Google Sheets
- ทดสอบเข้าสู่ระบบ Admin และลองเพิ่ม/แก้ไข/ลบข้อมูลทดสอบหนึ่งรายการ
- ตรวจสอบข้อมูลใน Google Sheets ว่าเปลี่ยนแปลงถูกต้องก่อนย้ายผู้ใช้งานจริง

## API routes
- `GET /health` ตรวจสถานะ Worker
- `POST /api/login` เข้าสู่ระบบ Admin
- `GET /api/me` ตรวจสอบ Session
- `GET /api/data` อ่านข้อมูลเว็บไซต์และหมวดหมู่
- `POST /api/action` จัดการข้อมูล (ต้องมี Admin Session)

## ข้อควรทราบ
- หน้าเว็บไซต์และ Worker เป็นโค้ดสาธารณะตามลักษณะ GitHub Pages แต่ไม่มีรหัสผ่านหรือ shared secret ฝังอยู่ในไฟล์เหล่านี้
- Google Apps Script API ต้องใช้ Script Property และ Worker Secrets ที่ตรงกัน
- Deployment รุ่นเก่าจะยังคงแยกจาก API Deployment ใหม่ ระหว่างทดสอบไม่ควรปิดระบบเดิม
