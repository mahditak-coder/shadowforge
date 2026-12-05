"""ساخت APK امضاشده و مستقل SHADOWFORGE از خط رسمی Web-to-APK Factory.
فقط پوشهٔ بستهبندی این محصول لمس میشود؛ کلید آزمایشی موجود تغییری نمیکند.
قفل افقی + تمامصفحهٔ غوطهور + حفظ چرخهٔ عمر Activity.
"""
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = "/data/data/com.termux/files/home/AI-Factory"
sys.path.insert(0, ROOT)
from core import paths  # noqa: E402
from core.engines import common  # noqa: E402
from core.engines import android as androidmod  # noqa: E402
from core.engines.webapk import WebApkEngine  # noqa: E402

SOURCE = "shadowforge"
WRAPPER = "shadowforge APK"
IMMERSIVE = """
    private void applyImmersive() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }
"""


class PolishedWebApk(WebApkEngine):
    def _prepare(self, wrapper, source, package, label, opts, log):
        rep = super()._prepare(wrapper, source, package, label, opts, log)
        d = paths.project_dir(wrapper)
        mf = d / "AndroidManifest.xml"
        text = mf.read_text(encoding="utf-8")
        if "screenOrientation" not in text:
            text = text.replace('android:exported="true">',
                                'android:exported="true" android:screenOrientation="landscape">')
            mf.write_text(text, encoding="utf-8")
        java = d / "java" / Path(package.replace(".", "/")) / "MainWebActivity.java"
        code = java.read_text(encoding="utf-8")
        if "SYSTEM_UI_FLAG_IMMERSIVE_STICKY" not in code:
            if "import android.view.View;" not in code:
                code = code.replace("import android.widget.LinearLayout;",
                                    "import android.view.View;\nimport android.widget.LinearLayout;")
            code = code.replace("setContentView(root);",
                                "setContentView(root);\n        applyImmersive();")
            code = code.replace("    @Override\n    protected void onPause() {",
                                IMMERSIVE + "\n    @Override\n    protected void onPause() {")
            java.write_text(code, encoding="utf-8")
        rep["immersive"] = "SYSTEM_UI_FLAG_IMMERSIVE_STICKY" in java.read_text(encoding="utf-8")
        rep["landscape"] = "screenOrientation" in mf.read_text(encoding="utf-8")
        return rep

    def verify_artifacts(self, out_dir, log, report=None):
        """همان سطح اطمینان Factory با مسیرهای واقعی این پروژه."""
        eng = androidmod.AndroidEngine()
        rep = eng.verify_artifacts(out_dir, log)
        apk = Path(out_dir) / "app-release.apk"
        with zipfile.ZipFile(apk) as z:
            names = set(z.namelist())
        needed = [
            "classes.dex", "assets/index.html", "assets/styles.css",
            "assets/js/game.js", "assets/js/main.js", "assets/js/combat.js",
            "assets/vendor/three/three.module.js", "assets/vendor/three/GLTFLoader.js",
            "assets/assets/models/soul_crystal.glb"
        ]
        problems = [f"missing-in-apk:{n}" for n in needed if n not in names]
        return {"ok": bool(rep["ok"] and not problems),
                "problems": (rep.get("problems") or []) + problems,
                "info": {"signed": rep["signed"], "badging": rep["badging"],
                         "apk_entries": len(names), "checked": needed}}


(common.config.PROJECTS_DIR / WRAPPER).mkdir(parents=True, exist_ok=True)
eng = PolishedWebApk()
log = common.RunLog()
opts = {
    "source_project": SOURCE,
    "product_type": "game3d-web",
    "package": "com.aifactory.test.shadowforge",
    "label": "SHADOWFORGE",
    "version": "1.1.4",
}
report = {"ok": False, "engine": eng.id, "version": "1.1.4",
          "source_head": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
          "source_branch": subprocess.check_output(["git", "branch", "--show-current"], text=True).strip(),
          "orientation": "landscape", "immersive": False, "stages": []}
try:
    av = eng.available()
    report["stages"].append({"stage": "environment", "ok": bool(av.get("ok")), "notes": av.get("notes")})
    if not av.get("ok"):
        raise RuntimeError("environment unavailable")
    built = eng.build(WRAPPER, opts, log)
    report["build"] = built
    report["immersive"] = bool((built.get("prepared") or {}).get("immersive"))
    report["landscape"] = bool((built.get("prepared") or {}).get("landscape"))
    out = Path(built["output_dir"])
    if not out.is_absolute():
        out = common.config.PROJECTS_DIR / out
    verified = eng.verify_artifacts(out, log, built)
    report["verification"] = verified
    runtime = eng.run(WRAPPER, {"report": built}, log)
    report["runtime"] = runtime
    report.update({"ok": bool(built.get("ok") and verified.get("ok")),
                   "apk": built.get("apk"), "sha256": built.get("sha256"),
                   "package": built.get("package"), "badging": built.get("badging")})
except Exception as exc:
    report["error"] = type(exc).__name__ + ": " + str(exc)[:500]
report["steps"] = log.steps
out_file = Path(__file__).parent / "apk-report.json"
out_file.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
print(json.dumps({k: report.get(k) for k in
                  ("ok", "version", "apk", "sha256", "package", "immersive", "landscape", "error", "runtime")},
                 ensure_ascii=False, indent=2, default=str))
