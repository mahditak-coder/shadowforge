# ممیزی فنی مستقل — SHADOWFORGE 1.1.3

**شاخهٔ ممیزی‌شده:** `fix/full-game-recovery-113`
**HEAD در زمان ممیزی:** `429e4a1002cca95642f60ced624ef202c849a63d`
**روش:** خواندن صرف منابع و شواهد موجود در مخزن. هیچ تستی اجرا، عکسی تولید، یا فایل دیگری تغییر داده نشد. دستورات git تنها خواندنی بودند (`branch --show-current`, `rev-parse`, `status`).

---

## خلاصهٔ حکم

| # | پرسش ممیزی | حکم |
|---|---|---|
| ۱ | حذف وابستگی مسیر رندر شخصیت به `MeshStandardMaterial` | **PASS** (کد) — ولی اثبات WebGL روی دستگاه **NOT TESTED** |
| ۲ | حذف پاس دوم رندر | **PASS** (کد، حلقهٔ اصلی) — ابزار تشخیصی هنوز دو رندر دارد |
| ۳ | حالتهای A–K و گزارش قابلکپی در APK | **PASS** (وجود کد/دارایی) — **NOT TESTED** (اجرای واقعی APK) + یک نقص منطقی در A/B |
| ۴ | مکانهای باقیماندهٔ مخفی شدن قهرمان | **PASS** (بازبینی ایستا) — هیچ مسیر مخفی کردن غیرتشخیصی در gameplay یافت نشد |
| ۵ | اثبات دیده شدن قهرمان روی Android واقعی | **NOT TESTED**؛ probe.headless **BLOCKED** |
| ۶ | ریسکهای باقیمانده | ۸ مورد در بخش ۶ |

**نتیجهٔ کلی:** ادعاهای ساختاری (متریال، پاس دوم، ابزارها) در کد برقراراند، اما معیار حیاتی «دیده شدن قهرمان در محیط واقعی» توسط شواهد موجود اثبات نمی‌شود. اعلام **READY** یا انتشار Release موجه نیست.

---

## ۱٫ آیا ادعای «مسیر رندر شخصیت دیگر به `MeshStandardMaterial` وابسته نیست» در کد صحت دارد؟

**حکم: PASS (شواهد کد).**

- `js/characters.js:70–74` صریحاً سه متریال ساخته میشود:
  - `solidMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })` — خط ۷۲
  - `metalMat = ... MeshBasicMaterial(...)` — خط ۷۳
  - `glowMat = ... MeshBasicMaterial({ vertexColors: true, toneMapped: false })` — خط ۷۴
- سایهٔ وجوه قبل از Shader در رنگ رئوس پخته شده است: `FACE_SHADE` در خط ۸ و محاسبهٔ `this.col.push(clamp(c.r * shade, ...))` در خط ۳۵ (`VoxelBatch.add`، خطوط ۲۱–۴۱). بنابراین نیاز به نورپردازی `MeshStandardMaterial` حذف شده است.
- تمام مشهای بدن با همان متریالها متصل میشوند: `attachBatch(...)` در خطوط ۸۳–۸۹ و فراخوانیهای آن در خطوط ۲۴۵–۲۵۴ (تنه، سر، دستها، پاها، شنل، سلاح) و ۳۶۴–۳۷۱ (جزئیات ویژهٔ شوالیه). تابع `attachBatch` خط ۸۵ عبارت است از `new THREE.Mesh(batch.geometry(), material)`؛ هیچ جای دیگری متریال ایجاد نمی‌شود.
- فلاش ضربه فقط کپی از متریالهای موجود میسازد و شرطش دقیقاً `o.material?.isMeshBasicMaterial && o.material.vertexColors` است (`js/characters.js:620–625`)؛ یعنی کد فرض میکند شخصیت `MeshBasicMaterial` است و در صورت بازگشت به `MeshStandardMaterial`-flash کار نمیکند.
- جستجو در تمام `js/*.js` نشان میدهد `MeshStandardMaterial` فقط در `js/world.js` (خطوط ۶۲، ۸۹، ۹۴، ۹۵، ۱۱۰، ۱۶۲، ۱۸۶، ۱۸۷، ۲۱۸، ۲۲۹، ۲۳۶، ۲۵۴) برای محیط و دشمنان صحنه استفاده میشود، **نه** در مسیر ساخت قهرمان/شخصیتها. `js/combat.js` نیز فقط از توابع `makeCharacter/updateCharacter/...` وارداتی از `characters.js` استفاده میکند (خط ۳).

**استثنای جزئی (ریسک کم):** `glowMat` (خط ۷۴) و متریال اسپرایتهای درخشان ساختهشده در `addGlow` (خطوط ۹۱–۹۵) برخلاف `solidMat`/`metalMat` گزینهٔ `fog:false` ندارند، در حالی که `this.scene.fog` در `js/world.js:38` و مه در تمام کیفیتها فعال است (`js/config.js:129–131`). این میتواند اجزای درخشان را کمی کمرنگ کند، ولی وابستگی به Shader پیچیده یا مخفی کردن کامل بدن نیست.

**NOT TESTED:** اینکه WebView اندروید واقعی این `MeshBasicMaterial`ها را کامپایل و رندر کند، توسط هیچ سابقهٔ اجرای دستگاهی اثبات نشده است (بخش ۵).

---

## ۲٫ آیا پاس دوم رندر واقعاً حذف شده است؟

**حکم: PASS (برای حلقهٔ اصلی رندر)، با یک قید مهم.**

- تنها فراخوانی رندر در حلقهٔ بازی، `this.renderer.render(this.scene, this.camera)` در `js/game.js:465` است.
- هیچ اثری از `clearDepth`، `autoClear = false`، یا `renderHeroLayer` در کد پروژه (`js/*.js`) یافت نمی‌شود. جستجو تنها به پیادهسازیهای داخلی `vendor/three` محدود میشود.
- تنها کامنت مربوطه در `js/game.js:19` («پاس دوم حذف شد») و حالت تشخیصی `I` در خط ۵۰۲ است که صریحاً `break` است و کاری نمیکند:
  `case 'I': /* پاس دوم در 1.1.3 حذف شد؛ وضعیت معادل H است */ break;`
- رشتهٔ `pass2=REMOVED` در `diagReport()` (`js/game.js:542`) **هاردکد شده** و اندازهگیری رفتار رندر نیست (ریسک مربوط به کیفیت شواهد در بخش ۶).

**قید:** عبارت «هیچ کد دوبار رندر نمیکند» نادرست است: ابزار تشخیصی `visibilityProbe()` دو بار صحنه را رندر میکند تا تفاوت پیکسلی با/بدون قهرمان بگیرد (`js/game.js:657–672`، رندرها در خط ۶۶۱، دو شات در خط ۶۷۱). این رندرها فقط هنگام فراخوانی صریح probe رخ میدهند، نه در حلقهٔ عادی. `softwareProbe()` (`js/game.js:561–643`) رندر نرمافزاری CPU است و WebGL را درگیر نمیکند. بنابراین «حذف پاس دوم از مسیر تولید» **PASS** است؛ «حذف تمام رندرهای دوتایی» **PASS نیست**، ولی ادعای رسمی دقیقاً همان پاس دوم مسیر اصلی است.

---

## ۳٫ آیا حالتهای تشخیصی A–K و گزارش قابلکپی در ساخت APK واقعی و قابلدسترساند؟

**حکم: ترکیبی — PASS (کد و بستهبندی)، NOT TESTED (دسترسپذیری اجرایی)، با نقص منطقی در A/B.**

### الف) واقعی بودن کد

- `applyDiagMode()` در `js/game.js:469–506` وجود دارد و پارامتر `?diag` در خط ۶۶ خوانده و در `startLevel()` خط ۱۵۰ اعمال میشود.
- رفتار واقعی موارد:
  - `A` (خط ۴۹۰–۴۹۴): محیط، دشمنان، VFX، حلقه و نور همراه را خاموش میکند؛ قهرمان `visible=true` میماند.
  - `B` (خط ۴۹۵–۴۹۶): دشمنان و VFX را خاموش میکند.
  - `C` (خط ۴۹۸): `p.root.visible = false` — تنها حالتی که قهرمان را عمداً مخفی میکند.
  - `E` (خط ۴۹۹): رنگ متریالها را سفید میکند؛ بازیابی در خطوط ۴۷۶–۴۸۱.
  - `F` (خط ۵۰۰): `mixer.timeScale = 0`.
  - `J` (خط ۵۰۱): `cameraFixed = true`.
  - `I` (خط ۵۰۲): no-op صریح چون پاس دوم حذف شده است.
  - **`D`, `G`, `H`, `K`** هیچ `case` اختصاصی ندارند و به `default: break` (خط ۵۰۳) میافتند؛ یعنی حالت پیشفرض/پایهاند، نه پیادهسازی مستقل. بنابراین ادعای «۱۱ حالت اعمال شد» در `docs/RECOVERY-1.1.3.md:29` و `docs/QA-1.1.3.md:17` از نظر معنایی اغراقآمیز است: تنها ۶ حالت (A/B/C/E/F/J) تغییر وضعیت واقعی ایجاد میکنند و `I` no-op است.
- `diagReport()` (`js/game.js:520–547`) و `copyReport()` (`js/game.js:548–557`) پیاده شدهاند. دکمههای ◎ ▣ ⧉ ● در `index.html:153–156` وجود دارند و با کلاس `hidden` (`styles.css:26`) شروع میشوند؛ تنها زمانی آشکار میشوند که `?debug` در URL باشد (`js/game.js:65` و ۷۱–۷۹). پنل debug در `index.html:178` و `js/game.js:773–797` است.
- `window.__GAME__` شامل `applyDiagMode`، `diagReport`، `visibilityProbe`، `softwareProbe` و `copyReport` بدون شرط `debug` در `js/game.js:799–838` قرار میگیرد (مسیر console/DevTools).

### ب) بستهبندی در APK

- `build/apk-report.json:255–266` تأیید میکند `assets/index.html`، `assets/js/game.js`، `assets/js/main.js`، `assets/js/combat.js` و vendorها داخل APK هستند؛ فهرست ۴۳ فایل در خطوط ۵۲–۹۶ شامل `js/characters.js`, `js/input.js`, `styles.css` و `index.html` است. بنابراین کد ابزارها **در بایتهای APK وجود دارد**.
- امضای v2/v3 PASS است (`build/apk-report.json:179–212`)؛ ولی این موضوع به تنهایی چیزی دربارهٔ اجرای واقعی ثابت نمیکند.

### ج) قابلدسترس بودن واقعی — **NOT TESTED**

- `build/apk-report.json:269–290` وضعیت runtime را صراحتاً `NOT TESTED` با `device_attached: false` و دلیل `no-adb-device-connected` ثبت میکند؛ تمامی STATUSها (`DEVICE_CONNECTED`, `APK_INSTALLED`, `ACTIVITY_LAUNCHED`, `WEBVIEW_PAGE_LOADED`, `JS_EXECUTED`, `INTERACTION_VERIFIED`) `NOT TESTED`اند.
- هیچ شاهدی وجود ندارد که WebView بومی پارامترهای `?debug=1` یا `?diag=A..K` را هنگام بارگذاری `file:///android_asset/index.html` (یا از طریق `shouldInterceptRequest`) دریافت کند؛ بنابراین آشکار شدن دکمهها و اعمال diag از طریق URL **اثبات نشده** است.
- میانبرهای صفحهکلید `I`/`P`/`S` در `js/input.js:156–158` قرار دارند، ولی قبل از آنها در خط ۱۵۰ شرط `if (!this.enabled) return;` وجود دارد؛ یعنی فقط هنگام بازی و با صفحهکلید فیزیکی کار میکنند. کاربر لمسی APK برای چهار ابزار به دکمههای HUD وابسته است که خود به `?debug` وابستهاند.
- «کپی گزارش» روی برخی WebViewها خودکار نیست: `copyReport()` ابتدا `navigator.clipboard.writeText` را امتحان و در `catch` یک `textarea` ایجاد میکند (`js/game.js:550–555`)؛ در حالت fallback کاربر باید با لمس طولانی کپی کند. این رفتار روی دستگاه **NOT TESTED** است.

### د) نقص منطقی قابلاثبات در حالتهای A/B — **PASS (کد)، نقص**

در `startLevel()` ترتیب چنین است: ساخت player خط ۱۴۸، `setupPlayerVisibility()` خط ۱۴۹، اعمال diag خط ۱۵۰، و **Spawn موج در خط ۱۵۶**. یعنی `applyDiagMode` قبل از وجود دشمنان اجرا میشود و حلقهٔ `this.enemies.forEach(...)` در خطوط ۴۸۳/۴۹۰/۴۹۵ با آرایهٔ خالی مواجه است. دشمنانی که بعداً توسط `new Enemy()` ساخته میشوند (`js/combat.js:384–388`) `visible` پیشفرض `true` دارند. بنابراین هنگام اجرای واقعی با `?diag=A` یا `?diag=B`، دشمنان اسپانشده **مخفی نمی‌شوند**، برخلاف توصیف حالتها.

`build/qa-113.mjs` این نقص را پوشش نمیدهد: خط ۱۶ ابتدا `__GAME__.startLevel(0)` را اجرا میکند، سپس خط ۲۷ حالتها را اعمال مینماید؛ یعنی دشمنان از قبل موجوداند و خروجی `enemies:[false,false,false]` در `build/qa-113-report.json` مربوط به اعمال دستی بعد از اسپاون است، نه مسیر URL در APK.

**حکم نهایی بخش ۳:** ابزارها واقعی و در APK بستهبندیشدهاند (**PASS**)، ولی دسترسپذیری اجرایی آنها در APK **NOT TESTED** است و حالتهای A/B در مسیر طبیعی شروع مرحله دچار نقص timing دارند.

---

## ۴٫ آیا مکان دیگری باقی مانده که قهرمان بتواند پنهان شود؟

**حکم: PASS (بازبینی ایستا) — هیچ مسیر مخفی کردن غیرعمدی در gameplay یافت نشد. موارد زیر بررسی شدند:**

| مکانیزم | شاهد | ارزیابی |
|---|---|---|
| toggle `visible` | `js/game.js:498` (`case C`) | عمدی و صرفاً تشخیصی |
| toggle `visible` در probe | `js/game.js:659` (`p.root.visible = withHero`)، بازیابی در خط ۶۶۷ (`finally`)؛ حلقه و نور در ۶۵۵–۶۵۶ و بازیابی ۷۰۶–۷۰۷ | موقت و محافظت شده توسط `finally`؛ تنها هنگام فراخوانی probe |
| حذف از صحنه / dispose | `Fighter.dispose()` → `js/combat.js:374`، فراخوانی از `clearEntities()` → `js/game.js:199` و `quit()` خط ۳۸۵؛ `Enemy.dispose()` → `js/combat.js:657` | چرخهٔ عمر موجودیت (شروع مرحله/ترک/مرگ)، نه مخفی شدن حین بازی |
| `disposeCharacter()` | `js/characters.js:661–667` (dispose geometry/sprite/material)؛ فراخوانی فقط از `dispose()`ها و `modelStats()` خط ۶۷۰–۶۸۰ | همانند بالا |
| تعویض متریال | کپی فلاش `js/characters.js:620–625`، بازگردانی رنگ `js/characters.js:645–654`، سفید کردن diag `js/game.js:476–481` و ۴۹۹ | هیچکدام `opacity=0` یا `visible=false` یا `alphaTest` مخفیکننده نمی‌شود |
| reparenting | ریشه در `js/characters.js:609–611` ساخته و یکبار در `js/combat.js:30` به `scene` اضافه میشود؛ مفاصل توسط `joint()` خطوط ۷۶–۸۱ به والد اضافه میشوند | هیچ جابهجایی والد دیگری یافت نشد |
| نوار جان | `this.bar.visible = this.hp < this.maxHp` — `js/combat.js:171` | فقط HUD سهبعدی، نه بدن |
| مه / tone mapping | `js/world.js:38`، `js/config.js:129–131`، `glowMat` خط ۷۴ و اسپرایت خط ۹۲–۹۵ فاقد `fog:false`اند | کمرنگ شدن احتمالی اجزای درخشان (ریسک کم)، نه مخفی شدن بدن |
| دوربین/Frustum | `cameraFixed` در `js/game.js:501`؛ `build/diag-report.txt:9–11` بbox و `frustumPass=true` | وضعیت صحنه در headless بدون اشکال است؛ ولی اثبات پیکسل روی دستگاه نیست |

**توجه:** `visibilityProbe()` دو بار رندر میکند و آخرین رندر آن بدون قهرمان است (`js/game.js:671`)؛ چون حلقهٔ اصلی در فریم بعد مجدداً رندر میکند، این امر دائمی نیست ولی در صورت فراخوانیروی دستگاه میتواند یک فریم چشمکزن ایجاد کند.

---

## ۵٫ آیا شواهد واقعاً دیده شدن قهرمان را روی دستگاه واقعی Android اثبات میکنند؟

**حکم: NOT TESTED. probeٔ WebGL headless: BLOCKED.**

شواهد موجود دقیقاً برعکس ادعای اثباتاند:

- `build/diag-report.txt:3` → `webgl=CONTEXT_LOST error=37442`
- `build/diag-report.txt:16` → `webglPixelProbe=BLOCKED(context-lost) heroPixels=-`
- `build/qa-113-report.json` در تمام ۱۱ حالت `probe.lost: true` و `pixels: 0` (مثلاً خطوط ۱۸–۲۱، ۴۰–۴۲، ۶۰–۶۲، …، ۲۲۷–۲۳۰)؛ `build/qa113-run.log:5–61` تمام حالتها را `BLOCKED` چاپ میکند.
- `build/qa-113-report.json:301–303` خلاصه تنها `PASS: 3` است و آن سه مورد عبارتاند از: کپسول، وجود رشتهها در گزارش متنی، و سیلوئت **نرمافزاری** (CPU). هیچکدام رندر WebGL واقعی نیستند.
- `build/diag-report.txt:7–11` میگوید `rootVisible=true meshes=22 renderable=22` و `frustumPass=true`. اینها **وضعیت گراف صحنه**اند، نه پیکسل؛ با context گم شده نمیتوانند دیده شدن را ثابت کنند.
- `build/diag-report.txt:15` (`softwareBodyPixels=33569`) و `build/qa-113-report.json:261` (`pixels: 33814`) هندسه را توسط رندرر نرمافزاری `softwareProbe()` (`js/game.js:561–643`) رستری میکنند؛ اثبات میکنند مدل سالم و قابلرستر است، **نه** اینکه WebGL در WebView اندروید آن را رسم میکند.
- تصاویر `build/mode-*.png` توسط `build/qa-113.mjs:34–35` از framebuffer headless با context-lost گرفته شدهاند؛ `docs/QA-1.1.3.md:24` خود صریحاً میگوید این تصاویر مدرک بصری نیستند. من هیچ عکس یا تست دیگری ایجاد نکردهام.
- `build/apk-report.json:269–290` نصب/اجرای دستگاه را `NOT TESTED` و `device_attached: false` ثبت میکند.
- اسناد رسمی خود پروژه نیز همین را میپذیرند: `docs/RECOVERY-1.1.3.md:33–34` (WebGL=BLOCKED، Android=NOT TESTED)، خط ۵۵ (`BLOCKED`، «READY اعلام نمی‌شود») و `docs/QA-1.1.3.md:20,24,26`.

**نتیجه:** معیار حیاتی شمارهٔ ۱ (دیده شدن قهرمان در محیط واقعی) **NOT TESTED** است؛ تلاش headless **BLOCKED** است. هیچ سابقهٔ «PASS»ای وجود ندارد که بتوان به آن استناد کرد.

---

## ۶٫ مهمترین ریسکهای باقیمانده (با شاهد)

| # | ریسک | اثر | شاهد | وضعیت |
|---|---|---|---|---|
| ۱ | **عدم اثبات روی دستگاه واقعی** — تمامی مراحل نصب/اجرا/تعامل NOT TESTED و probeٔ WebGL با context-lost | نمیتوان ادعا کرد مشکل «ناپدید بودن قهرمان» حل شده است | `build/apk-report.json:269–290`؛ `build/diag-report.txt:3,16`؛ `docs/RECOVERY-1.1.3.md:55` | **NOT TESTED / BLOCKED** |
| ۲ | **عدم انطباق قابلاثبات APK با کد ممیزی‌شده** — متادیتای بیلد `git_sha=374c2ef…` است در حالی که HEAD شاخه `429e4a1…` است و آن SHA در تاریخچهٔ محلی یافت نمی‌شود | نمیتوان تضمین کرد بایتهای APK دقیقاً همان منبع خواندهشدهاند (هرچند فهرست داراییها مطابق است) | `build/apk-report.json:19` در مقابل `git rev-parse HEAD`؛ فهرست بررسیشده در ۲۵۵–۲۶۶ | **BLOCKED** (اطمینان منبع) |
| ۳ | **پارامترهای `?debug` / `?diag` در WebView بومی آزمایش نشدهاند** | دکمهها و حالتها ممکن است در عمل قابلدسترس نباشند؛ کاربر لمسی نمیتواند I/P/S بزند و کنسول هم ندارد | `js/game.js:65–66,71–79`؛ `js/input.js:150,156–158`؛ `index.html:153–156`؛ `build/apk-report.json:269–290` | **NOT TESTED** |
| ۴ | **نقص timing حالتهای A/B** — diag قبل از `spawnWave` اعمال میشود؛ دشمنان بعداً قابلرویت میمانند | ابزار تشخیصی فقط Player/A محیط را در APK واقعی جدا نمیکند | `js/game.js:150` در مقابل ۱۵۶؛ `js/combat.js:384–388`؛ `build/qa-113.mjs:16,27` | **PASS (کد)** — نقص تأییدشده |
| ۵ | **گزارش diag فیلد متریال را اندازهگیری نمیکند** — عبارت `material=${...material?.type || 'n/a'}` چون فرزند اول ریشه یک `Group` (`hips`) است همیشه `n/a` میدهد، در حالی که رشتهٔ `vertexColors=true fog=false` هاردکد شده؛ و `pass2=REMOVED` هاردکد است | تست «تمام فیلدها موجوداند» حتی با متریال اشتباه PASS میشود؛ شواهد گمراهکنندهاند | `js/game.js:540,542`؛ `js/characters.js:105` (`hips`)؛ `build/diag-report.txt:12,14`؛ `build/qa-113.mjs:43–46` | **PASS (کد)** — ریسک کیفیت شاهد |
| ۶ | **۴ حالت تشخیصی عملاً no-op اند** — D/G/H/K به `default` میافتند و I صریحاً `break` است | ادعای «۱۱ حالت مستقل» دقیق نیست؛ ممکن است کاربر انتظار جداسازی متفاوتی داشته باشد | `js/game.js:489–504`؛ `docs/QA-1.1.3.md:13–17` | **PASS (کد)** — اغراق مستند |
| ۷ | **مه، اجزای درخشان را تحت تأثیر قرار میدهد** — `glowMat` و اسپرایتهای `addGlow` فاقد `fog:false`اند، مه در تمام سطوح کیفیت فعال است | کمرنگ شدن چشمها/کریستالها؛ تأثیر جزئی بر تشخیصپذیری قهرمان (بدن اصلی با solidMat/metalMat فاقد مه است) | `js/characters.js:74,91–95` در مقابل ۷۲–۷۳؛ `js/world.js:38`؛ `js/config.js:129–131` | ریسک کم — **NOT TESTED** |
| ۸ | **عملکرد/حافظه و کپی خودکار گزارش روی دستگاه اندازهای نشده** — `preserveDrawingBuffer:true` و دو رندر در probe میتوانند هزینه داشته باشند؛ fallback کپی نیاز به لمس طولانی دارد | تجربهٔ کاربر و قابلیت ارسال گزارش در APK نامشخص | `js/game.js:20–21,548–557,657–672`؛ `docs/RECOVERY-1.1.3.md:37` | **NOT TESTED** |

---

## نتیجهٔ نهایی ممیز

ادعاهای «متریال سادهٔ بدون `MeshStandardMaterial`»، «حذف پاس دوم از حلقهٔ رندر» و «وجود کد ابزار تشخیصی و گزارش متنی» از نظر کد و محتوای بستهٔ APK **PASS**اند. با این وجود، شواهد موجود حاوی مشکلات کیفیتی (فیلد `material=n/a` هاردکد شده، حالتهای no-op، نقص timing حالتهای A/B، عدم انطباق SHA بیلد)اند و **هیچ مدرکی مبنی بر دیده شدن قهرمان بر روی یک دستگاه واقعی Android وجود ندارد**؛ رندر WebGL headless نیز با `CONTEXT_LOST` مواجه و **BLOCKED** است. بنابراین وضعیت کلی همان است که اسناد پروژه اعلام کردهاند: **BLOCKED / NOT TESTED**، نه READY.

---

**مسیر دقیق فایل نوشتهشده:**
`/data/data/com.termux/files/home/AI-Factory/projects/shadowforge/docs/audit/final-audit-113.md`

**خلاصهٔ تکخطی:** اصلاحات ساختاری ۱٫۱٫۳ در کد PASSاند ولی اثبات دیده شدن قهرمان روی Android واقعی NOT TESTED و probeٔ WebGL BLOCKED است، همراه با نقصهای timing و کیفیت شواهد که مانع اعلام READY میشود.
