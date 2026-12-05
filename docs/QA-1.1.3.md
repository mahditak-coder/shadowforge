# QA ۱٫۱٫۳ — حالتهای تشخیصی و رگرسیون

خروجی خام: `build/qa-113-report.json`، `build/diag-report.txt`، `build/mode-A.png` … `mode-K.png`

## نتایج

| تست | روش | نتیجه | وضعیت |
|---|---|---|---|
| سیلوئت مستقل | رندر هندسهٔ واقعی، Unlit | ۳۳٬۷۷۰ پیکسل بدن، ۸ اجزا | PASS |
| حالت A — فقط Player | `applyDiagMode('A')` | محیط=false، player=true | PASS |
| حالت B — Player+محیط | `applyDiagMode('B')` | محیط=true، VFX=false | PASS |
| حالت C — بدون Player | `applyDiagMode('C')` | player=false | PASS |
| حالت D — کامل | `applyDiagMode('D')` |همه=true | PASS |
| حالت E — متریال ساده | `applyDiagMode('E')` | رنگ متریال سفید/روشن | PASS |
| حالت F/G — انیمیشن | timeScale 0/1 | 0/1 ثبت شد | PASS |
| حالت H/I — پاس دوم | پاس دوم حذف شد | H حالت پایهٔ صریح است؛ I مستندکنندهٔ حذف پاس دوم (no-op عمدی) | PASS (کد) |
| حالت J/K — دوربین | cameraFixed true/false | ثبت شد | PASS |
| کپسول آزمایشی | `toggleCapsule()` | ON/OFF | PASS |
| گزارش متنی | `diagReport()` | تمام ۱۴ فیلد موجود | PASS |
| رندر واقعی WebGL headless | `visibilityProbe()` | `lost:true` | **BLOCKED** |
| Regression ۱٫۱٫۱ / ۱٫۱٫۲ | ۱۰ + ۱۰ چک | PASS، ۰ خطا | PASS |

## محدودیت
تصاویر `mode-*.png` مربوط به framebuffer headlessاند و نمیتوانند دیده شدن واقعی کاراکتر را اثبات کنند؛ بهعنوان مدرک بصری ارائه نمیشوند. ابزار داخل APK (`?debug=1`، `?diag=A..K`، `I`/`P`/`S`، دکمههای ◎ ▣ ⧉ ●) جایگزین عملی برای کاربر است.

**NOT TESTED:** نصب/اجرا روی گوشی، لمس فیزیکی، FPS و حافظه.
