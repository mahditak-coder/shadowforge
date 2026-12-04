# گزارش QA واقعی — SHADOWFORGE ۱٫۰٫۰

زمان اجرا: ۲۰۲۶-۱۲-۰۴ · محیط: Chromium 156 headless + CDP، بوم 1280×720 · اسکریپت: `build/qa.mjs` توسط `build/run_qa.mjs`
خروجی خام: `build/qa-report.json` · نتیجهٔ کلی منطق: `ok: true`، خطای کنسول: **۰**

## نتایج

| مورد | نتیجه | مدرک واقعی |
|---|---|---|
| بارگذاری بازی و ورود به منو | PASS | `ready: true`, `state: menu`, canvas 1280×720 |
| GLTFLoader و GLB محلی | PASS | `crystalGLBStatus: loaded`، ۲ کریستال در مرحلهٔ ۱ (`crystals: 2`) |
| بارگذاری مرحله و موج اول | PASS | `state: playing`, `zone: 0`, `wave: 1`، دشمنان: skeleton×2 + darkArcher |
| ورودی لمسی جویاستیک | PASS | لمس CDP: موقعیت (0,6) → (0.906, 4.188)، بردار حرکت ثبت شد |
| حملهٔ لمسی و برخورد | PASS | مجموع HP دشمنان ۱۲۸ → ۱۱۳ |
| کمبو و کشتن دشمن | PASS | `killed: 1`، زنجیرهٔ سهضربهای در کد و انیمیشن موجود است |
| جاخالی | PASS | `ok: true`, `invuln: 0.34`, `dodgeTime: 0.24` |
| قدرت ویژه | PASS | `ok: true`، اجرا بدون خطا |
| اولتیمیت | PASS | `ok: true`، شارژ ۱۰۰ → ۰ |
| پیشروی موجها | PASS | ۱ → ۲ → ۳ → ۴ (باس) |
| باس چندفازه | PASS | نگهبان ویرانهها ۶۲۰ HP، فاز ۰ → ۱ پس از آسیب |
| پیروزی و ذخیرهٔ آفلاین | PASS | `state: results`, `levelsCleared: 1`، مقدار ذخیرهشده در localStorage = ۱ |
| سه منطقه بارگذاری میشوند | PASS | `zoneIndex` ۱ و ۲، دشمنان و صحنه ساخته شدند |
| خروج به منو | PASS | `state: menu` |
| خطاهای کنسول/استثنا | PASS | ۰ مورد |
| **رندر واقعی WebGL در headless** | **BLOCKED** | `isContextLost() = true`, `gl.getError() = 37442`; تمام پرچمهای SwiftShader، `--disable-gpu` و مکعب سادهٔ آزمایشی همان نتیجه را دادند |
| **تصویر واقعی از صحنهٔ سهبعدی** | **BLOCKED** | کانvas پس از lost context سفید میشود؛ تصاویر zone/boss/qa-result در `build/` فقط نشاندهندهٔ همین محدودیتاند و **بهعنوان مدرک بصری قابل استفاده نیستند** |
| تصاویر واقعی رابط کاربری | PASS | `build/ui-menu.png`, `ui-heroes.png`, `ui-levels.png`, `ui-shop.png`, `ui-settings.png`, `ui-guide.png` — رندر واقعی DOM/CSS |
| FPS و draw call واقعی GPU | NOT TESTED | بهعلتlost context، اعداد `fps: ~60` و `drawCalls: 120` مربوط به حلقهٔ JSاند، نه اندازهگیری واقعی GPU |
| کیفیت بصری مدلها/سایه/VFX در اجرا | NOT TESTED | بدون رندر واقعی نمیتوان آن را تأیید کرد (نورها و پارامترها محافظهکارانه تنظیم شدهاند) |
| نصب و اجرا روی Poco X3 Pro | NOT TESTED | دستگاه متصل نیست (`device_attached: false`) |
| لمس روی دستگاه واقعی | NOT TESTED | فقط رویدادهای CDP شبیهسازی شدند |

## ساخت APK

| مورد | نتیجه | مدرک |
|---|---|---|
| موتور WebAPK فابریکا | PASS | `engine: web-view-apk`, `ok: true` |
| امضای APK | PASS | `apksigner_verify: true` |
| بستهٔ بدون مجوز INTERNET | PASS | `badging`, `local_assets: true` |
| قفل افقی + تمامصفحه | PASS | `landscape: true`, `immersive: true` |
| فایلهای حیاتی داخل APK | PASS | `classes.dex`, `assets/index.html`, `assets/js/game.js`, GLB و Three.js محلی |
| SHA-256 | PASS | `ea9298b5e96c6609b480bee9ab16b0c85b16b870814891c7dba7c4d24a720c3f` |
| نصب/اجرای روی دستگاه | NOT TESTED | بدون adb device |

## یادداشت صداقت
هیچ موردی فقط بهدلیل وجود کد PASS نشده است. مواردی که از طریق CDP و localStorage و ریاضیات بازی قابل اندازهگیری بودند اجرا و ثبت شدند. آنچه نیازمند رندر یا دستگاه واقعی است صریحاً BLOCKED یا NOT TESTED مانده است. تصاویر سفید صحنهٔ سهبعدی پنهان نشدهاند؛ در `build/` نگهداری میشوند تا محدودیت قابل بازبینی باشد.
