package io.github.jkusa87art.monitor

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.JsPromptResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.util.Locale

/** Monitor by Paker — interfejs to wspólny kod z folderu shared/ (WebView). */
class MainActivity : Activity() {

    private lateinit var web: WebView
    // napisy w języku wybranym w interfejsie (do tego czasu: systemowym)
    private var texts: Context? = null
    private var fileCb: ValueCallback<Array<Uri>>? = null

    private companion object {
        private var goneAt = -60_000L
        const val REQ_FILE = 12
        const val HOST = "appassets.androidplatform.net"
        const val APP_URL = "https://$HOST/assets/index.html"
        const val MAX_BASE64 = 45 * 1024 * 1024
        val ALLOWED_HOSTS = setOf<String>()
        val NAME_RE = Regex("[\\p{L}\\p{N}_ ().-]{1,100}\\.[A-Za-z0-9]{1,8}")
        val BAD_EXT = Regex(".*\\.(exe|bat|cmd|com|msi|scr|ps1|vbs|lnk|dll|reg|jar|pif|hta|cpl|apk)", RegexOption.IGNORE_CASE)
        val MIME_RE = Regex("(text/csv|text/plain)")
    }

    private fun localOrigin(u: Uri) = u.scheme == "https" && u.host == HOST && u.userInfo == null && (u.port == -1 || u.port == 443)
    private fun allowedNet(u: Uri) = u.scheme == "https" && u.host != null && u.host in ALLOWED_HOSTS && u.userInfo == null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0B101B")
        window.navigationBarColor = Color.parseColor("#0B101B")

        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0B101B"))
        setContentView(PakerEdge.wrap(this, web))

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW

        web.webViewClient = object : WebViewClient() {
            /* Gdy systemowi zabraknie pamięci, zamyka proces strony. Bez tej obsługi Android zamykał wtedy cały program. */
            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                android.util.Log.w("PakerMonitor", "WebView renderer gone, crash=" + detail.didCrash())
                (view.parent as? android.view.ViewGroup)?.removeView(view)
                gone = true; if (shown) window.decorView.post { revive() }
                return true
            }
            // pliki programu + (tylko jeśli program tego wymaga) wskazane serwery; reszta jest blokowana
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (localOrigin(request.url) && request.url.path?.startsWith("/assets/") == true) loader.shouldInterceptRequest(request.url)
                else if (allowedNet(request.url)) null
                else WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), null)

            // wszystko spoza aplikacji blokujemy (linki otwiera most openUrl)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                request.url.toString() != APP_URL &&
                    !(!request.isForMainFrame && request.url.scheme == "https" && request.url.host == "pakersoft.com") // instrukcja w ramce
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean {
                if (url != APP_URL) { result.cancel(); return true }
                AlertDialog.Builder(this@MainActivity).setMessage(message)
                    .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }.show()
                return true
            }

            override fun onJsPrompt(view: WebView, url: String, message: String, defaultValue: String?, result: JsPromptResult): Boolean {
                if (url != APP_URL) { result.cancel(); return true }
                val input = EditText(this@MainActivity)
                input.setText(defaultValue ?: "")
                AlertDialog.Builder(this@MainActivity).setMessage(message).setView(input)
                    .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm(input.text.toString()) }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }.show()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams,
            ): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = callback
                return try {
                    startActivityForResult(params.createIntent(), REQ_FILE)
                    true
                } catch (e: Exception) {
                    fileCb = null
                    false
                }
            }
        }

        web.addJavascriptInterface(Bridge(), "PakerAndroid")
        web.addJavascriptInterface(PakerFolder.Js(this), "PakerFolderAndroid")
        web.loadUrl(APP_URL)
    }

    private var gone = false
    /** Okno od nowa: od razu, gdy je widać, a w tle dopiero po powrocie. */
    private fun revive() {
        if (!gone || isFinishing || isDestroyed) return
        gone = false; val now = android.os.SystemClock.elapsedRealtime(); val again = now - goneAt < 10_000; goneAt = now
        if (again) finish() else recreate() // pada raz za razem: nie kręcimy się w kółko
    }
    private var shown = false
    override fun onStart() { super.onStart(); shown = true; if (gone) window.decorView.post { revive() } }
    override fun onStop() { shown = false; super.onStop() }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_FILE) {
            fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCb = null
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // „wstecz” nie zamyka od razu programu z niezapisaną pracą: przekazujemy je stronie
        web.evaluateJavascript("(window.pakerBack && window.pakerBack()) || false") { r ->
            if (r != "true") { @Suppress("DEPRECATION") super.onBackPressed() }
        }
    }

    override fun onPause() {
        web.evaluateJavascript("window.pakerPause && window.pakerPause()", null)
        super.onPause()
    }

    override fun onDestroy() {
        fileCb?.onReceiveValue(null)
        fileCb = null
        web.removeJavascriptInterface("PakerAndroid")
        web.destroy()
        super.onDestroy()
    }

    private fun tr(id: Int): String = (texts ?: this).getString(id)

    private fun toast(msg: String) = runOnUiThread { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show() }

    private fun validExport(name: String, mime: String, b64: String): ByteArray {
        require(b64.length <= MAX_BASE64)
        require(NAME_RE.matches(name) && !BAD_EXT.matches(name) && !name.startsWith(".") && !name.endsWith("."))
        require(MIME_RE.matches(mime))
        val bytes = Base64.decode(b64, Base64.DEFAULT)
        require(bytes.size <= 34 * 1024 * 1024)
        return bytes
    }

    private fun shareBytes(bytes: ByteArray, name: String, mime: String) {
        val dir = File(cacheDir, "share")
        dir.mkdirs()
        dir.listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 86400000 }?.forEach { it.delete() }
        val f = File(dir, java.util.UUID.randomUUID().toString() + "-" + name)
        f.writeBytes(bytes)
        val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
        val i = Intent(Intent.ACTION_SEND).apply {
            type = mime
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newRawUri(name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runOnUiThread { startActivity(Intent.createChooser(i, tr(R.string.share_title))) }
    }

    /** Most JS → Android (wywoływany ze strony jako window.PakerAndroid). */
    inner class Bridge {
        @JavascriptInterface fun version(): String = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }
        /** „Aktualizuj” przy nowej wersji: Menedżer aplikacji Paker instaluje sam; bez niego program otwiera plik z wydania. */
        @JavascriptInterface fun openManager(): Boolean {
            val p = "io.github.jkusa87art.pakermenedzer"; val i = packageManager.getLaunchIntentForPackage(p) ?: packageManager.getLeanbackLaunchIntentForPackage(p) ?: return false
            runOnUiThread { try { startActivity(i) } catch (e: android.content.ActivityNotFoundException) { } }; return true
        }
        @JavascriptInterface
        fun saveFile(b64: String, name: String, mime: String): Boolean {
            return try {
                val bytes = validExport(name, mime, b64)
                if (PakerFolder.save(this@MainActivity, name, mime) { it.write(bytes) } != null) toast(tr(R.string.saved).format(PakerFolder.label(this@MainActivity)))
                else if (Build.VERSION.SDK_INT >= 29) { toast(tr(R.string.save_failed)); return false }
                else {
                    // Android 7–9: bez uprawnień do pamięci – pokazujemy menu udostępniania (można zapisać na dysku)
                    shareBytes(bytes, name, mime)
                }
                true
            } catch (e: Exception) {
                toast(tr(R.string.save_failed))
                false
            }
        }

        @JavascriptInterface
        fun shareFile(b64: String, name: String, mime: String) {
            try {
                shareBytes(validExport(name, mime, b64), name, mime)
            } catch (e: Exception) {
                toast(tr(R.string.share_failed))
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            if (url.length > 8192 || url.any { it.isWhitespace() || it.isISOControl() || it == '\\' }) return
            val uri = Uri.parse(url)
            if (!(uri.scheme.equals("https", true) || uri.scheme.equals("http", true)) || uri.host.isNullOrEmpty() || uri.userInfo != null) return
            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (e: ActivityNotFoundException) {
                    toast(tr(R.string.no_app))
                }
            }
        }

        @JavascriptInterface
        fun setLang(code: String) {
            val cfg = Configuration(resources.configuration)
            cfg.setLocale(Locale.forLanguageTag(code))
            texts = createConfigurationContext(cfg)
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Monitor by Paker", text))
            }
        }


        /** Surowe dane o urządzeniu; opis układa wspólny kod (hw.js). Bez identyfikatorów i numerów seryjnych. */
        @JavascriptInterface
        fun monInfo(): String {
            val o = org.json.JSONObject()
            fun text(p: String): String = try { File(p).readText().take(60000) } catch (e: Exception) { "" }
            try {
                o.put("maker", Build.MANUFACTURER).put("model", Build.MODEL).put("board", Build.BOARD).put("hardware", Build.HARDWARE)
                if (Build.VERSION.SDK_INT >= 31) o.put("soc", (Build.SOC_MANUFACTURER + " " + Build.SOC_MODEL).trim())
                o.put("release", Build.VERSION.RELEASE).put("sdk", Build.VERSION.SDK_INT).put("patch", Build.VERSION.SECURITY_PATCH).put("abi", Build.SUPPORTED_ABIS.firstOrNull() ?: "")
                o.put("cpuinfo", text("/proc/cpuinfo"))
                val n = Runtime.getRuntime().availableProcessors()
                o.put("cores", n)
                val max = org.json.JSONArray()
                for (i in 0 until n) max.put(text("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_max_freq").trim().toLongOrNull() ?: 0L)
                o.put("max", max)
                val mi = android.app.ActivityManager.MemoryInfo()
                (getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(mi)
                o.put("ram", mi.totalMem)
                val sf = android.os.StatFs(Environment.getDataDirectory().path)
                o.put("disk", sf.blockCountLong * sf.blockSizeLong)
                @Suppress("DEPRECATION") val d = windowManager.defaultDisplay
                val m = android.util.DisplayMetrics()
                @Suppress("DEPRECATION") d.getRealMetrics(m)
                o.put("screen", "${m.widthPixels} × ${m.heightPixels}").put("hz", d.refreshRate.toDouble())
                o.put("boot", System.currentTimeMillis() - android.os.SystemClock.elapsedRealtime())
            } catch (e: Exception) { }
            return o.toString()
        }

        @JavascriptInterface
        fun monNotify(text: String) {
            if (text.length <= 300) toast(text)
        }

        @JavascriptInterface
        fun monRead(): String {
            val rows = org.json.JSONArray()
            fun add(id: String, hw: String, hwt: String, type: String, name: String, v: Double) {
                if (v.isNaN() || v.isInfinite()) return
                rows.put(org.json.JSONArray().put(id).put(hw).put(hwt).put(type).put(name).put(v))
            }
            try {
                val bi = registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                if (bi != null) {
                    val level = bi.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1)
                    val scale = bi.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1)
                    if (level >= 0 && scale > 0) add("bat/level", "Bateria", "battery", "level", "Poziom naładowania", level * 100.0 / scale)
                    val t = bi.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
                    if (t != Int.MIN_VALUE && t != 0) add("bat/temp", "Bateria", "battery", "temp", "Temperatura baterii", t / 10.0)
                    val mv = bi.getIntExtra(android.os.BatteryManager.EXTRA_VOLTAGE, 0)
                    if (mv > 0) add("bat/volt", "Bateria", "battery", "voltage", "Napięcie", mv / 1000.0)
                }
                val bm = getSystemService(Context.BATTERY_SERVICE) as android.os.BatteryManager
                val cur = bm.getLongProperty(android.os.BatteryManager.BATTERY_PROPERTY_CURRENT_NOW)
                if (cur != Long.MIN_VALUE && cur != 0L) {
                    // większość urządzeń podaje mikroampery, część miliampery – odróżniamy po wielkości
                    val amps = if (Math.abs(cur) >= 10000L) cur / 1e6 else cur / 1e3
                    add("bat/curr", "Bateria", "battery", "current", "Prąd", amps)
                }
            } catch (e: Exception) { }
            try {
                val am = getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
                val mi = android.app.ActivityManager.MemoryInfo()
                am.getMemoryInfo(mi)
                if (mi.totalMem > 0) {
                    val gb = 1073741824.0
                    val used = mi.totalMem - mi.availMem
                    add("mem/load", "Pamięć", "memory", "load", "Pamięć", used * 100.0 / mi.totalMem)
                    add("mem/used", "Pamięć", "memory", "data", "Pamięć używana", used / gb)
                    add("mem/avail", "Pamięć", "memory", "data", "Pamięć dostępna", mi.availMem / gb)
                }
            } catch (e: Exception) { }
            try {
                val sf = android.os.StatFs(Environment.getDataDirectory().path)
                val total = sf.blockCountLong * sf.blockSizeLong
                val free = sf.availableBlocksLong * sf.blockSizeLong
                if (total > 0) add("disk/data", "Pamięć masowa", "storage", "load", "Zajęte miejsce", (1.0 - free.toDouble() / total) * 100.0)
            } catch (e: Exception) { }
            try {
                val pm = getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
                if (Build.VERSION.SDK_INT >= 29) add("therm/status", "Termika", "board", "factor", "Stan termiczny (0–6)", pm.currentThermalStatus.toDouble())
                if (Build.VERSION.SDK_INT >= 30) {
                    val h = pm.getThermalHeadroom(0)
                    if (!h.isNaN()) add("therm/headroom", "Termika", "board", "factor", "Zapas termiczny", h.toDouble())
                }
            } catch (e: Exception) { }
            try {
                val zones = java.io.File("/sys/class/thermal").listFiles()
                zones?.filter { it.name.startsWith("thermal_zone") }?.sortedBy { it.name }?.take(60)?.forEach { z ->
                    val type = try { java.io.File(z, "type").readText().trim() } catch (e: Exception) { z.name }
                    val raw = try { java.io.File(z, "temp").readText().trim().toDouble() } catch (e: Exception) { return@forEach }
                    val c = if (Math.abs(raw) > 1000) raw / 1000.0 else raw
                    if (c > -40 && c < 150) add("thermal/" + z.name, "Strefy termiczne", if (type.contains("cpu", true)) "cpu" else "board", "temp", type, c)
                }
            } catch (e: Exception) { }
            try {
                val n = Runtime.getRuntime().availableProcessors()
                for (i in 0 until Math.min(n, 16)) {
                    val khz = try { java.io.File("/sys/devices/system/cpu/cpu" + i + "/cpufreq/scaling_cur_freq").readText().trim().toDouble() } catch (e: Exception) { continue }
                    add("cpu/clock/" + i, "CPU", "cpu", "clock", "Rdzeń " + i, khz / 1000.0)
                }
            } catch (e: Exception) { }
            return rows.toString()
        }

    }
}
