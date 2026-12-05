# SHADOWFORGE: Realms of Chaos

بازی اکشن فانتزی ایزومتریک ۲٫۵ بعدی برای اندروید — کاملاً مستقل، آفلاین و بدون وابستگی به اینترنت.

**وضعیت:** بیلد ۱٫۱٫۴ — بازیابی بصری: متریال Lambert با emissive، تعمیر رنگ رئوس ۱۸ مدل و نورپردازی پایه

**مخزن عمومی:** https://github.com/mahditak-coder/shadowforge
شاخهها: `game/shadowforge-v1` (۱٫۰٫۰) · `upgrade/1.1-quality-overhaul` (۱٫۱٫۰) · `fix/1.1.1-visual-gameplay-audit` (۱٫۱٫۱) · `fix/player-render-root-cause` (۱٫۱٫۲) · `fix/full-game-recovery-113` (۱٫۱٫۳) · `fix/character-visual-recovery-114` (۱٫۱٫۴)

**گزارش بازیابی:** `docs/RECOVERY-1.1.4.md` · **QA:** `docs/QA-1.1.3.md`, `docs/QA-1.1.4.md`

---

## اجرا

```bash
python3 -m http.server 8137
# مرورگر: http://127.0.0.1:8137/index.html
```

برای حالت موبایل، صفحه را در landscape باز کنید. تجربهٔ بهینه: ۱۲۸۰×۷۲۰ یا بالاتر.

## کنترل

| عمل | لمس | کیبورد |
|---|---|---|
| حرکت | جویاستیک چپ | WASD / جهتنما |
| حمله و کمبو | دکمهٔ ⚔ | Space / J |
| جاخالی | دکمهٔ DODGE | K |
| قدرت ویژه | دکمهٔ SP | L |
| اولتیمیت | دکمهٔ ULT (پر شدن نوار) | U |
| توقف | دکمهٔ Ⅱ | Esc |

## ساختار

```
index.html          رابط کاربری و import map
styles.css          طراحی فانتزی RTL و چیدمان landscape
js/config.js        تمام دادهها (قهرمان، دشمن، باس، منطقه، اقتصاد)
js/characters.js    مدلسازی رویهای ووکسل + AnimationClip + State Machine
js/combat.js        مبارزه، هوش مصنوعی، باسهای چندفازه، پرتابهها
js/world.js         سه محیط، نور، سایه، موانع
js/vfx.js           ذرات GPU، هشدارها، اعداد آسیب
js/audio.js         صدای رویهای WebAudio
js/input.js         جویاستیک لمسی و کیبورد
js/ui.js            منوها، HUD، فروشگاه، نتایج
js/save.js          ذخیرهٔ آفلاین localStorage
js/game.js          موتور بازی، دوربین ایزومتریک، موجها
vendor/three/       Three.js r180 محلی + GLTFLoader + BufferGeometryUtils
assets/models/      soul_crystal.glb (مدل GLB رویهای ما)
build/              اسکریپتهای QA، ساخت APK و مدل GLB
docs/               GDD، طراحی هنری، مراحل، داراییها، QA و تحویل
```

## ساخت APK

```bash
python3 build/build_apk.py
```

خروجی امضاشده توسط موتور WebAPK فابریکا در مسیر ثبتشده در `build/apk-report.json` قرار میگیرد.
پوشهٔ بستهبندی جداگانهٔ `projects/shadowforge APK` ایجاد میشود و هیچ پروژهٔ دیگری تغییر نمیکند.

## تست

```bash
node build/run_qa.mjs        # QA واقعی با Chromium headless + CDP
node build/run_ui.mjs        # تصاویر واقعی از رابط کاربری
```

**محدودیت محیطی ثبتشده:** در Chromium headless این محیط، context وبگل بلافاصله lost میشود
(حتی برای یک مکعب ساده و با تمام پرچمهای SwiftShader). بنابراین تصاویر صحنهٔ سهبعدی قابل تهیه نیستند؛
منطق بازی، ورودی لمسی، مبارزه، باسها و ذخیره توسط QA واقعی تأیید شدهاند. جزئیات در `docs/QA-REPORT.md`.

## تنظیمات نمونه

`config.example.json` شکل تنظیمات محلی را نشان میدهد. بازی تنظیمات واقعی را خودکار در `localStorage` با کلید
`shadowforge.save.v1` ذخیره میکند. هیچ Token، کلید یا Credentialای در مخزن وجود ندارد و نباید اضافه شود.

## مجوزها

Three.js r180 و GLTFLoader تحت مجوز MIT. مدل GLB و تمام مدلها/صداها توسط خود پروژه بهصورت رویهای تولید شدهاند.
هیچ Asset تجاری، کلید یا سرویس آنلاین در مخزن نیست. جزئیات: `docs/ASSETS.md`.
