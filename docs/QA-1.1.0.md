# QA نسخهٔ ۱٫۱٫۰ — نتایج واقعی

**روش:** Chromium headless + CDP، ورودی واقعی `Input.dispatchTouchEvent`، خروجی خام `build/qa-110-report.json` و `build/qa-report.json`.

## چکهای اختصاصی ۱٫۱٫۰ (۹ مورد — همگی PASS)

| چک | نتیجه | مدرک |
|---|---|---|
| حضور و دید قهرمان | PASS | `exists:true`, `visible:true`, `visibleMeshes:22/22`, `onScreen:true`, `radius:0.42`, `ring:true`, `light:true` |
| پرش واقعی | PASS | لمس دکمه → `grounded:false, y:1.42, vy:2.3, state:jump`؛ سپس `grounded:true, y:0` |
| لمس همزمان حرکت + حمله | PASS | `moveMag:0.61` و کاهش HP دشمن ۱۲۸→۱۱۳ در همان بازه |
| لمس همزمان حرکت + جاخالی | PASS | `dodgeTime:0.108`, `invuln:0.208`, بردار حرکت غیرصفر |
| کمبو با ورودی متوالی | PASS | `combo:1`, `state:attack` |
| Hit-stop | PASS | `hitStop:0.035` |
| تلهگراف تکراری | PASS | `[true, true]` |
| ذخیرهٔ تنظیمات لمسی | PASS | `saved:120`, `--ctrl-scale:1.2` |
| خطای کنسول | PASS | ۰ مورد |

**نتیجهٔ کلی:** `ok: true`.

## Regression ۱٫۰٫۰ (۱۷ مورد — PASS)

همهٔ چکهای قبلی (بارگذاری، GLB، موجها، حمله، جاخالی، ویژه، اولتیمیت، باس چندفازه، پیروزی، ذخیره، سه منطقه، خروج) بدون خطا اجرا شدند: `build/qa-report.json` — `ok:true`, ۰ خطا.

## تشخیص قهرمان

`build/diag-hero.json` و `build/diag-hero-projection.png`: قهرمان در گراف صحنه و داخل Frustum است (`NDC ≈ (0, 0.068)`). علت مشکل ۱٫۰٫۰ خوانایی بصری بود، نه ناپدید شدن هندسه.

## BLOCKED / NOT TESTED

- **BLOCKED:** رندر پایدار WebGL در Chromium headless (بین اجراها contextLost مشاهده شد) → تصاویر صحنهٔ سهبعدی و اندازهگیری GPU معتبر نیستند.
- **NOT TESTED:** نصب و اجرای APK روی Poco X3 Pro / Android 12، لمس فیزیکی، FPS و حافظهٔ واقعی (دستگاه متصل نیست).
- **NOT TESTED:** تأیید بصری نهایی جزئیات Sword Knight و افکتها روی دستگاه واقعی.

هیچ PASSای بدون مدرک اعلام نشده است؛ اعداد فوق مستقیماً از فایلهای خروجی QA خوانده شدهاند.
