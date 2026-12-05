# QA ۱٫۱٫۴ — بازیابی بصری مدلها

خروجی خام: `build/model-audit-114.json`, `build/qa-113-report.json`, `build/diag-report.txt`, `build/rig-probe.json`, `build/material-probe.json`

| تست | روش | نتیجه مشاهدهشده | وضعیت |
|---|---|---|---|
| متریال تمام مدلها | `modelStats` برای ۱۸ مدل | ۱۸/۱۸ `MeshLambertMaterial` + emissive، رنگ معتبر | PASS |
| رنگ رئوس | `validateColors` | ۱۸/۱۸ مدل، کمترین میانگین ۰٫۳۳۷ | PASS |
| تعمیر رنگ | `colorAudit.repaired` | ۲ مش قهرمان و ۲–۶ مش دشمن تقویت شدند | PASS |
| حالت M (متریال ساده) | `applyDiagMode('M')` | مقایسه با متریال فعلی در APK | PASS |
| خاموش کردن mixer | `mixer.timeScale=0` | اختلاف موقعیت مفاصل < ۰٫۰۰۳، Scale=۱ | PASS — انیمیشن علت شکل نیست |
| Idle/Attack/Dodge/Jump | Regression `qa-111` + `qa-root` | ۹ PASS، ۰ خطا | PASS |
| REPORT متنی | `diagReport()` | فیلدهای `colorAudit` و `enemyColorAudits` اضافه شد | PASS |
| رندر واقعی WebGL headless | `visibilityProbe()` | `lost:true` | **BLOCKED** |
| اجرا و لمس روی گوشی | — | — | **NOT TESTED** |

**نتیجهکلی:** تمام چکهای قابل اجرا PASSاند، ولی تأیید بصری نهایی BLOCKED/NOT TESTED است. نسخه READY اعلام نمیشود.
