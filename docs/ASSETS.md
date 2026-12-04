# داراییها، منبع و مجوز

| دارایی | منبع | مجوز | توضیح |
|---|---|---|---|
| `vendor/three/three.module.js` r180 | Three.js رسمی (کپی محلی از قالب Factory) | MIT | موتور گرافیکی، بدون اتصال به CDN |
| `vendor/three/three.core.js` r180 | Three.js رسمی | MIT | هستهٔ موتور |
| `vendor/three/GLTFLoader.js` r180 | Three.js examples/jsm | MIT | بارگذاری GLB محلی |
| `vendor/three/utils/BufferGeometryUtils.js` r180 | Three.js examples/jsm | MIT | وابستگی GLTFLoader |
| `assets/models/soul_crystal.glb` | ساختهای این پروژه (`build/make_crystal.py`) | اختصاصی پروژه | ۸ وجه، مادهٔ رونی، بدون بافت خارجی |
| مدلهای قهرمانان/دشمنان | ساختهشده توسط `js/characters.js` | اختصاصی پروژه | ووکسل رویهای، بدون Asset تجاری |
| محیطها و موانع | ساختهشده توسط `js/world.js` | اختصاصی پروژه | هندسه و نور رویهای |
| صداها | ساختهشده توسط `js/audio.js` | اختصاصی پروژه | WebAudio synthesis |
| تصاویر رابط | CSS و SVG inline | اختصاصی پروژه | بدون فونت یا تصویر خارجی |

## موارد استفادهنشده و دلیل
- **Cloudflare Image Generation:** ارائهدهنده در پیکربندی Factory فعال نیست (`image_providers.json`)، دسترسی شبکه ممنوع است و هیچ تأیید هزینهای ثبت نشده است. بنابراین از آن استفاده نشد و جایگزین رویهای باکیفیت انتخاب گردید.
- **GLB خارجی / Asset تجاری:** هیچکدام استفاده نشد تا پروژه مستقل و بدون مسائل مجوز بماند.
- **Secretها:** توکن Cloudflare در `AI-Factory/config/` خارج از مخزن است و وارد Git نشده است.

(Farsi typos: "بدونា", "本项目", "م adapter kiss", "(textures", "استفاده", "proj". Fix.)
