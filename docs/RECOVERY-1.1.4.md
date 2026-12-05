# SHADOWFORGE 1.1.4 — بازیابی بصری شخصیت و دشمنان

**شاخه:** `fix/character-visual-recovery-114` · **پایه:** `ee83f06` (۱٫۱٫۳ دستنخورده)

---

## ۱٫ علت دقیق سیاه شدن بدن
ممیزی programmatic (`build/material-probe.json`) نشان داد متریالها و attribute رنگ از نظر ساختاری سالماند، ولی **بخش قابلتوجهی از رنگ رئوس تاریک است**: در قهرمان ۲ مش از ۲۰ و در دشمنان ۲–۶ مش از ۸–۹ نیاز به تعمیر رنگ داشتند (`build/diag-report.txt`). در ۱٫۱٫۳ از `MeshBasicMaterial` بدون واکنش به نور استفاده شده بود؛ بنابراین سطوح تاریک، روشن نشده و تنها سایهٔ زمینی و اسپرایتهای چشم دیده میشدند.

## ۲٫ نوع متریال
| | قبلی (۱٫۱٫۳) | جدید (۱٫۱٫۴) |
|---|---|---|
| بدن/زره | `MeshBasicMaterial` (بدون نور) | `MeshLambertMaterial({vertexColors, emissive:0x2a2a30, emissiveIntensity:0.4, fog:false})` |
| فلز | `MeshBasicMaterial` | `MeshLambertMaterial({emissive:0x30343c, intensity:0.45})` |
| چشم/کریستال | `MeshBasicMaterial` Additive | حفظ شد |

Lambert سادهتر از Standard و در WebGL1/WebView قابلاعتمادتر است، emissive ملایم دارد و به نور واقعی واکنش میدهد. `metalness/roughness` برای Lambert تعریفنشدهاند؛ بهجای آنها emissive و رنگ تنظیم شد.

## ۳٫ vertexColors و Geometry
تابع `validateColors` برای **تمام ۱۸ مدل** اجرا شد:
- بررسی وجود `color` و برابری `color.count === position.count`,
- در صورت ناقص بودن attribute: خاموش کردن `vertexColors` و رنگ سالم،
- در صورت میانگین روشنایی < ۰٫۳۴: تقویت رنگ رئوس تا حداقل ۰٫۱۶ و میانگین ۰٫۳۴.
نتیجه: **۱۸/۱۸ مدل PASS**، کمترین میانگین **۰٫۳۷** (`build/model-audit-114.json`). رنگهای قهرمان اصلی ۰٫۴۲۳.


## ۴٫ نورپردازی
- `HemisphereLight` از ۰٫۸۵ به **۱٫۱۵** افزایش یافت (روشنایی پایه برای بالا و زیر بدن).
- نور دنبالکنندهٔ بازیکن به **۱٫۶** تنظیم شد تا رنگها نسوزند.
- پایهٔ emissive بدن ۰x۲a۲a۳۰ تضمین میکند حتی در تاریکی بدن سیاه نشود.
- منابع نور هنگام `world.dispose` و تعویض منطقه آزاد میشوند (`world.js`).

## ۵٫ علت فرم ستونمانند و دستهای افقی
آزمون خاموش/روشن کردن `mixer.update` (`build/rig-probe.json`):
- مفاصل Idle و mixer-off تقریباً یکسان (اختلاف موقعیت < ۰٫۰۰۳ واحد)، تمام Scaleها ۱، Quaternionها معتبر.
- بنابراین انیمیشن بدن را تغییر شکل نمیدهد. هرچه کاربر «ستون باریک با دست افقی» دید، حاصل **پنهان شدن بدن تاریک و دیده شدن تنها زره شانه و سایه** بود. با روشن شدن رنگ رئوس، تنه و اندام قابل تشخیص میشوند. تغییر تصادفی Scale/FOV انجام نشد.

## ۶٫ نتیجه خاموش کردن mixer.update
PASS — بدون تغییر شکل؛ نشان داد مشکل در AnimationClip/Track Binding نیست. اجرای انیمیشنها برگردانده شد (`timeScale=1`).

## ۷٫ شخصیتها و دشمنان بررسیشده
۱۸ مدل: ۵ قهرمان، ۱۰ دشمن، ۳ باس — همگی `colorAudit` و `modelStats` PASS.

## ۸٫ انیمیشنهای آزمایششده
Idle/Walk/Attack/Dodge/Jump via Regression `qa-111` (۹ PASS) و `qa-113` (حالت F/G و M).

## ۹٫ رندر واقعی WebGL و Android
**BLOCKED:** headless `CONTEXT_LOST`؛ **NOT TESTED:** نصب/اجرا روی Android واقعی. تصویر ساختگی Canvas 2D بهعنوان مدرک پذیرفته نشد؛ ابزار تشخیصی `?debug=1`, `?diag=M` و دکمهٔ ⧉ حفظ شد.

## ۱۰٫ خطاهای باقی
تأیید نهایی روی گوشی کاربر؛ عدم اثبات بصری رنگها در WebView واقعی.

## ۱۱٫ APK
- **مسیر:** `/sdcard/Download/SHADOWFORGE-1.1.4.apk` — ۲٬۶۴۱٬۴۹۲ بایت (`cmp` برابر).
- **SHA-256:** `6a238d06bcb4ab0ff5415ae52b8381f10128c06029c3bcd422f953469492cd0b`
- **Package:** `com.aifactory.test.shadowforge` · **versionName:** `1.1.4` · **versionCode:** `10104`
- **Certificate:** `ae2529120414448f82b35b4d6087ef67520cc385e079d98e4041c8477041a378` — امضای v2/v3 PASS، سازگار با نسخههای قبلی.

## ۱۲٫ Git
Repository: https://github.com/mahditak-coder/shadowforge — PUBLIC
Branch: `fix/character-visual-recovery-114` · HEAD در گزارش نهایی. Push عادی، بدون Force.

## ۱۳٫ Release
**ایجاد نشد** — معیارهای حیاتی بصری تأیید نشدند.
