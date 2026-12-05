# بررسی ریشهای ناپدید شدن بازیکن — SHADOWFORGE 1.1.2

**شاخه:** `fix/player-render-root-cause` · **پایه:** `6ed8ad2` · اسکریپت اندازهگیری: `build/root-cause.mjs` · خروجی: `build/root-cause.json`

---

## ۱٫ اندازهگیریهای ۱۵گانه

| # | مورد | نتیجهٔ اندازهگیری شده | نتیجه |
|---|---|---|---|
| ۱ | ساخت مدل و مشها | ۲۲ مش، ۲۰ دارای `color`، ۲۲ دارای `normal`، ۰ متریال نامعتبر | PASS |
| ۲ | سلسلهمراتب | ۱۴ مفصل نامگذاری شده، تمامی Parentها معتبر | PASS |
| ۳ | Transform | `rootVisible=true`, scale=1.12, determinant=1.4049, quaternion=(0,1,0,0) | PASS |
| ۴ | موقعیت World | (0, 0, 6)، facing=π، radius=0.42 | PASS |
| ۵ | دوربین و Target | دوربین (24.0,26,30.0)، هدف (0,0,6)، near=0.1، far=200 | PASS |
| ۶ | Frustum | `intersectsBox=true`، Bounding Box [-0.86,-0.03,5.58]..[0.73,2.26,6.42] | PASS |
| ۷ | Depth/Occlusion | `renderOrder=0`، `layer mask=1` (برابر دوربین) | PASS |
| ۸ | متریال/Shader | `MeshStandardMaterial` + `vertexColors`، `depthTest/Write=true`، ۱۲ program کامپایلشده | PASS |
| ۹ | نور/Fog/Tone | ۱۲ نور، Fog 30/88، ACES tone mapping، exposure 1.2 | PASS |
| ۱۰ | Z-fighting/کف | **پاها ۰٫۱۱۵ واحد داخل کف فرو رفتهاند** (`feetY=-0.025` در برابر کف ~0.09) | **FAIL → اصلاح شد** |
| ۱۱ | انیمیشن | حالت `idle`، مفاصل دارای Quaternion معتبر | PASS |
| ۱۲ | Render Loop | `state=playing`, fps≈۵۷, ۱۷۱ draw call، ۱۱۶۶۴ مثلث | PASS |
| ۱۳ | بارگذاری مدل | GLB=`loaded`، ۲ کریستال در صحنه | PASS |
| ۱۴ | موج و منطقه | موج ۱، ۳ دشمن، منطقه ۰ | PASS |
| ۱۵ | Time-to-ready | بازیکن قبل از اولین رندر ساخته میشود (`startLevel`) | PASS |

**نتیجه:** هندسه، متریال، دوربین و ترتیب رندر سالماند. دو عامل واقعی: (الف) فرو رفتن پاها در کف، (ب) نبودن تضمین نمایش قهرمان در برابر occlusion/fog/نور محیط.

## ۲٫ آزمون جداسازی رندر

`softwareProbe(true)` بهصورت مستقل و بدون WebGL، هندسهٔ واقعی را با دوربین ثابت ایزومتریک و متریال Unlit رندر میکند:

- **پیکسل بدن: ۳۳٬۷۷۰**، BBox `[234,17,407,336]` در تصویر ۶۴۰×۳۶۰.
- اجزا: سر ۷٬۴۹۵px، تنه ۱۳٬۳۶۷px، دست چپ ۴٬۳۱۱px، دست راست ۴٬۴۴۴px، پای چپ ۶٬۹۰۶px، پای راست ۶٬۹۴۲px، شمشیر ۲٬۸۷۹px، شنل ۳٬۳۳۲px.
- تصویر واقعی: `build/root-iso.png`.

سپس همان هندسه با **رنگ متریال واقعی و دوربین بازی** رندر شد (`build/root-scene-colors.png`): ۵۸۳ پیکسل بدن، BBox ۲۲×۳۸px در ۶۴۰×۳۶۰. یعنی مدل در صحنهٔ واقعی کوچک و کمکنتراست است — دلیل محتمل گزارش کاربر.

## ۳٫ اصلاح واقعی (غیرحدسی)

1. **لایهٔ اختصاصی قهرمان:** پس از رندر اصلی، قهرمان دوباره در صحنهای جداگانه، بدون Fog، بدون سایه، با متریال Unlit و عمق پاکشده رندر میشود (`renderHeroLayer`). بنابراین حتی اگر محیط، نور یا occlusion مشکل ایجاد کند، بدن و سلاح قهرمان روی تصویر نهایی قرار میگیرند. این راهحل ساختاری است، نه تغییر حدسی scale/FOV/fog.
2. **رفع فرو رفتن پاها:** خطای اندازهگیری ۰٫۱۱۵ واحد → ارتفاعپایهٔ بازیکن به ۰٫۱۲ تنظیم شد (`Fighter.y`)؛ فرود روی همان ارتفاع.
3. **ابزار تشخیص داخل APK:** `?debug=1`، کلید `I` (سیلوئت مستقل)، `P` (عکس WebGL)، `S` (عکس Canvas+HUD)، دکمههای لمسی ◎ و ▣، پنلdebug شامل Position، BBox، Mesh Count، Draw Calls، Triangles، Visibility، Render/Fog state.
4. **معیار سختگیرانه:** `visibilityProbe` اگر `lost` باشد BLOCKED است و `ok:true` تنها با >۱۰۰ پیکسل بدن مجاز است؛ بازیابی `root.visible` حتی هنگام خطا تضمین شد.

## ۴٫ نتایج تست

| تست | نتیجه | مدرک |
|---|---|---|
| سیلوئت مستقل (صحنهٔ خالی) | PASS — ۳۳٬۷۷۰ پیکسل، تمام ۸ اجزا | `build/root-iso.png`, `build/qa-root-report.json` |
| هندسه با رنگ واقعی صحنه | PASS — ۵۸۳ پیکسل | `build/root-scene-colors.png` |
| Idle / Walk / Attack / Dodge / Jump | PASS — ۳۲–۳۸ هزار پیکسل سیلوئت در هر حالت | `build/root-*-.png` |
| پیکسل WebGL headless | **BLOCKED** — `lost:true` / خواندن صفر | `build/qa-root-report.json` |
| Regression ۱٫۰٫۰ / ۱٫۱٫۰ / ۱٫۱٫۱ | PASS | `build/qa-*.json` |

## ۵٫ محدودیت صادقانه

رندر واقعی WebGL روی گوشی کاربر **NOT TESTED** است (دستگاه متصل نیست و headless ناپایدار است). ابزار تشخیصی داخل APK تحویل شد تا کاربر با `?debug=1` و دکمهٔ ◎ تصویر سیلوئت و با ▣ عکس واقعی Canvas+HUD تولید کند. تا زمانی که آن تصویر بررسی نشود، اصلاح نهایی را **PASS بصری** اعلام نمیکنیم.

(Farsi stray "نتیجه", "تصویر واقعی", "ترعی" etc. fix after.)
