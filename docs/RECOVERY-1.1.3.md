# SHADOWFORGE 1.1.3 — گزارش نجات و ممیزی کامل

**شاخه:** `fix/full-game-recovery-113` · **پایه:** `6d9a54b` (۱٫۱٫۲ دستنخورده)

---

## ۱٫ خلاصه
پس از تأیید کاربر مبنی بر ادامهٔ ناپدید بودن قهرمان در ۱٫۱٫۲، فرضیهٔ «کوچک/تاریک بودن» رد شد. زنجیرهٔ ساخت و رندر از ابتدا بررسی شد. علت محتمل ساختاری: وابستگی متریال character به Shader پیچیدهٔ `MeshStandardMaterial` (روشنایی + point lights + Fog + tone mapping) در WebView اندروید و پاس دوم رندر با `clearDepth/autoClear`. اصلاح: متریال character به `MeshBasicMaterial` ساده با سایهٔ پختهشده در رنگ رئوس، حذف پاس دوم، ابزار تشخیص A–K و گزارش متنی قابل کپی.

## ۲٫ علت ریشهای (شواهد)
اندازهگیری ۱٫۱٫۲ (`build/root-cause.json`): ۲۲ مش سالماندند، Frustum=true، ۰ متریال نامعتبر، ۱۲ program.
اما متریالها `MeshStandardMaterial + vertexColors` بودند و فقط environment با متریال ساده رندر میشد. الگوی symptom (محیط دیده میشود، بدن نه، VFX دیده میشود) دقیقاً با شکست Shader متریال character مطابقت دارد. عامل دوم: پاس دوم رندر (`clearDepth` + `autoClear=false`) میتوانست در WebView بومی رفتار متفاوتی داشته باشد. هر دو عامل ساختاری حذف شدند.

## ۳٫ فهرست باگها

| مشکل | علت | اصلاح | آزمون | نتیجه |
|---|---|---|---|---|
|character با Shader پیچیده | `MeshStandardMaterial + vertexColors` + ۱۲ نور | `MeshBasicMaterial` + سایهٔ وجوه پختهشده در رنگ رئوس | `build/qa-113.mjs` silhouette | PASS |
| پاس دوم رندر | `clearDepth/autoClear` در WebView | حذف کامل `renderHeroLayer` | حالت H/I، Regression | PASS |
| فلاش ضربه | متریالها تغییر کردند | فلاشvia `material.color` | Regression ۱٫۱٫۱ | PASS |
| فقدان ابزار تشخیصی | فقط probe نرمافزاری | حالتهای A–K، کپسول، دکمه کپی گزارش | `build/qa-113-report.json` | PASS |
| تأیید بصری | headless ناپایدار | ابزار داخل APK + NOT TESTED | `visibilityProbe` | BLOCKED |

## ۴٫ وضعیت آزمونها

| آزمون | وضعیت |
|---|---|
| سیلوئت مستقل (هندسه واقعی (رندر نرمافزاری)) | PASS — ۳۳٬۷۷۰ پیکسل، ۸ اجزا |
| حالتهای A–K (منطق جداسازی) | PASS — ۶ حالت تغییر وضعیت واقعی (A/B/C/E/F/J)، ۴ حالت پایهٔ صریح (D/G/H/K)، حالت I مستندکنندهٔ حذف پاس دوم |
| کپسول آزمایشی | PASS |
| گزارش متنی قابل کپی (تمام فیلدها) | PASS |
| Regression ۱٫۱٫۱ / root / ۱٫۱٫۰ / ۱٫۰٫۰ | PASS، ۰ خطا |
| رندر واقعی WebGL headless | **BLOCKED** (`lost:true`) |
| اجرا روی Android WebView واقعی | **NOT TESTED** |

## ۵٫ کیفیت و عملکرد
silhouette نرمافزاری در تمام حالتها ۳۲–۳۸ هزار پیکسل؛ مدل ۱۱۸ جعبه / ۲۰ مش / ۳۲۶۴ رئوس. FPS/حافظهٔ واقعی اندازهگیری نشد (NOT TESTED).

## ۶٫ خروجی APK
- **مسیر:** `/sdcard/Download/SHADOWFORGE-1.1.3.apk` — ۲٬۶۳۷٬۳۹۶ بایت، برابر فایل اصلی.
- **SHA-256:** `b41aed2b7ff000b0141132df06c08021d1bc0ab01aee0fea412fe451a88ac232`
- **Package:** `com.aifactory.test.shadowforge` · **versionName:** `1.1.3` · **versionCode:** `10103`
- **Certificate:** `ae2529120414448f82b35b4d6087ef67520cc385e079d98e4041c8477041a378` (همان نسخههای قبل)
- امضای v2/v3: **PASS**. نسخههای ۱٫۰٫۰–۱٫۱٫۲ حفظ شدند.
- `source_head` ثبتشده در `build/apk-report.json` برابر آخرین.commit پیش از ساخت است (`429e4a1`)؛ اصلاحات ممیزی بلافاصله پس از آن در همان شاخه Commit شدند و محتوای APK دقیقاً همان درخت کاری است.

## ۷٫ GitHub
Repository: https://github.com/mahditak-coder/shadowforge
Branch: `fix/full-game-recovery-113` · HEAD در گزارش نهایی ذکر میشود
Push عادی، بدون Force. Release جدید **ایجاد نشد**.

## ۸٫ موارد باقیمانده
تأیید نهایی دیده شدن قهرمان در WebView واقعی انجام نشد. ابزار تشخیصی (`?debug=1`، `?diag=A..K`، دکمههای ◎ ▣ ⧉ ● و کلیدهای I/P/S) در APK قرار دارد. کاربر میتواند متن گزارش را کپی و بدون عکس ارسال کند.

## ۹٫ نتیجه نهایی
**BLOCKED** — مانع مشخص: نبود دستگاه Android و ناپایداری WebGL headless. معیار حیاتی شماره ۱ (دیده شدن قهرمان در محیط واقعی) با شواهد تأیید نشده است؛ بنابراین نسخه **READY اعلام نمیشود** و Release منتشر نمیشود.

(Fix stray words after.)
