# QA ۱٫۱٫۱ — نتایج واقعی و طبقهبندی صادقانه

**روش:** Chromium + CDP، لمس واقعی `Input.dispatchTouchEvent` (سطح مرورگر، نه دستگاه فیزیکی).
خروجی خام: `build/qa-111-report.json` · بازبینی مستقل روششناسی: `docs/audit/qa-review-111.md`.

## نتایج `qa-111` (۱۰ چک)

| چک | روش | نتیجهٔ مشاهدهشده | وضعیت |
|---|---|---|---|
| `modelStats` | شمارش واقعی در ساخت مدل | ۱۱۸ جعبه، ۲۰ مش، ۳۲۶۴ رئوس، ۴ اسپرایت | PASS |
| `combo3` | ۳ لمس واقعی متوالی | `attack, attack2, attack3` | PASS |
| `holdAttack` | نگه داشتن انگشت ۱ ثانیه | ۳ حمله در `attackLog` | PASS |
| `moveAttack` | لمس همزمان جویاستیک+حمله، بدون جعل موقعیت | جابهجایی ۱٫۲۹۷، حمله ۳→۵، HP ۵۷→۳۶ | PASS |
| `moveDodge` | لمس همزمان (پس از آماده شدن طبیعی کولداون) | جابهجایی ۳٫۹۰۴، `inv:0.058` | PASS (با رزرو: لحظهٔ خواندن post-dodge است) |
| `moveJump` | لمس همزمان (پس از فرود طبیعی) | `y:1.316`, `grounded:false`, `state:jump` | PASS |
| `pixelVisibility` | دو رندر واقعی با/بدون قهرمان + `readPixels` | `ok:false, lost:true` | **BLOCKED** |
| `layout-1024` / `layout-1920` | تغییر واقعی اندازهٔ نمایشگر |همهٔ کنترلها داخل کادر | PASS |
| `settings` | رویداد مصنوعی `input` | `btnSize=130`, `--btn-scale=1.3` | PASS (داده/CSS) — لمس اسلایدر NOT TESTED |

**خلاصه:** ۹ PASS، ۰ FAIL، ۱ BLOCKED. `okNoFail:true` ولی **`releaseReady:false`** زیرا تأیید بصری مسدود است.

## Regression

| مجموعه | تعداد چک | نتیجه |
|---|---|---|
| `build/qa-report.json` (۱٫۰٫۰) | ۱۷ | PASS، ۰ خطای کنسول |
| `build/qa-110-report.json` (۱٫۱٫۰) | ۹ | PASS، ۰ خطا — کمبو اکنون `combo:3` / `attack3` |

## تشخیص نمایش قهرمان — علت واقعی

- دو رندر متوالی **اختلاف draw call** نشان دادند (۱۶۸ با قهرمان در برابر ۱۴۴ بدون او؛ مثلثها ۱۱۴۹۲ در برابر ۹۸۵۲) — یعنی هندسهٔ قهرمان واقعاً به GPU ارسال میشود؛ حذف هندسه علت نیست.
- `readPixels` در headless SwiftShader حتی با `preserveDrawingBuffer` صفر برمیگرداند و گاه context Lost میشود؛ بنابراین **پیکسلهای بدن قهرمان تأییدنشده باقی میمانند (BLOCKED)**. ابزار داخل بازی (`P` در حالت `?debug=1` و `__GAME__.visibilityProbe()`) برای تولید تصویر قابل بررسی روی دستگاه ساخته شد.
- شکست احتمالی ۱٫۰٫۰ احتمالاً خوانایی بصری (اندازهٔ کوچک، مه نزدیک، نور کم) بوده است؛ اصلاحات: مقیاس ۱٫۱۲، میدان دید ۱۸، مه ۳۰–۸۸، حلقه و نور همراه، مدل ۱۱۸ جعبهای.

## موارد NOT TESTED / BLOCKED

- **BLOCKED:** تأیید پیکسلی و بصری مدل، انیمیشن، VFX، نور و سایه در headless.
- **NOT TESTED:** نصب APK و اجرا، لمس فیزیکی، FPS/حافظه روی Poco X3 Pro / Android 12.
- **NOT TESTED:** drag-aim دستی (پیادهسازی نشده)، کشیدن اسلایدرها با انگشت، باس تحت لمس واقعی، مرحلهٔ دوم و سوم.
- **رزروها:** `moveDodge`، `moveJump` با dm/dodgeTime لحظهای و `settings` با رویداد مصنوعی؛ جزئیات در `docs/audit/qa-review-111.md`.

هیچ تستی فقط با نبود خطای JavaScript PASS نشده است؛ معیارهایی که قابل اندازهگیری نبودند BLOCKED/NOT TESTED ثبت شدند.
