package com.batteryfitness.webapp

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import java.io.ByteArrayInputStream
import java.io.FileNotFoundException

/**
 * Shows the web app from the APK's own assets, so the whole battery, pose tests included, works
 * with no network.
 *
 * The page is served from https://appassets.androidplatform.net/ (a secure origin, so the camera
 * and IndexedDB work) by answering its requests from assets/www. Everything else, such as the sync
 * server, goes to the network as usual. Three things a browser does for a web page are done here:
 * the camera permission, printing to PDF, and saving a file.
 */
class WebAppActivity : Activity() {

    private lateinit var web: WebView
    private var pendingCamera: PermissionRequest? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeo: Pair<String, GeolocationPermissions.Callback>? = null
    // The signing key and the wrapping key of the Android Keystore
    // (docs/development/BRIDGE_SIGNING.md). The logic and its tests are in BridgeCrypto.kt.
    private val crypto = SigningBridgeLogic(KeystoreSigner(), StateKeyWrapper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // an 800 m run is minutes of filming
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        // no white flash before the page's title screen
        web.setBackgroundColor(getColor(R.color.splash))
        // a WebView ignores its own padding, so the insets go on this frame around it
        val frame = FrameLayout(this)
        frame.addView(
            web,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            ),
        )
        setContentView(frame)
        fitSystemBars(frame)

        with(web.settings) {
            javaScriptEnabled = true
            // localStorage and IndexedDB hold the athletes, results and videos
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            // only used for a person who ticked the location item of the consent (the page decides)
            setGeolocationEnabled(true)
            // No pinch or double-tap zoom: a zoomed page moves the fixed camera screen (the capture
            // button and every text on it) to one side, and the assessor cannot tell why
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isHorizontalScrollBarEnabled = false
        web.addJavascriptInterface(Bridge(), "AndroidBridge")

        web.webViewClient =
            object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? = serveAsset(request.url)

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean =
                    // the app never navigates away from itself
                    request.url.host != HOST
            }
        web.webChromeClient =
            object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE !in request.resources) {
                            request.deny()
                            return@runOnUiThread
                        }
                        if (
                            checkSelfPermission(Manifest.permission.CAMERA) ==
                                PackageManager.PERMISSION_GRANTED
                        ) {
                            request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                        } else {
                            pendingCamera = request
                            requestPermissions(arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
                        }
                    }
                }

                // The page asks for the position only for a person who agreed to it. The Android
                // permission is asked now, and the answer is not remembered
                // (retain = false), so every recording is a fresh decision. There is no background
                // location and no coarse fallback.
                override fun onGeolocationPermissionsShowPrompt(
                    origin: String,
                    callback: GeolocationPermissions.Callback,
                ) {
                    runOnUiThread {
                        if (origin != "https://$HOST") {
                            callback.invoke(origin, false, false)
                            return@runOnUiThread
                        }
                        if (
                            checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
                                PackageManager.PERMISSION_GRANTED
                        ) {
                            callback.invoke(origin, true, false)
                        } else {
                            pendingGeo?.second?.invoke(pendingGeo?.first, false, false)
                            pendingGeo = Pair(origin, callback)
                            requestPermissions(
                                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION),
                                REQ_LOCATION,
                            )
                        }
                    }
                }

                // <input type="file" capture>: the photo of the scale display and the wall
                // reference photo.
                override fun onShowFileChooser(
                    view: WebView,
                    callback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams,
                ): Boolean {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = callback
                    return try {
                        startActivityForResult(params.createIntent(), REQ_FILE)
                        true
                    } catch (e: Exception) {
                        fileCallback = null
                        false
                    }
                }
            }

        // tools/android/run_probe.sh opens the device probe in this same WebView:  --es page
        // probe.html. Debug builds only, so a
        // release build cannot be sent anywhere but the app itself.
        val page =
            if (BuildConfig.DEBUG && intent.getStringExtra("page") == "probe.html") "probe.html"
            else "index.html"
        if (savedInstanceState == null) web.loadUrl("https://$HOST/$page")
        else web.restoreState(savedInstanceState)
    }

    /**
     * Android 15 and later draw apps edge to edge, so without this the page runs under the status
     * bar, the navigation bar and the keyboard. The page is inset by the size of each, and the bars
     * take the page's own background (Bridge.setEdges).
     */
    private fun fitSystemBars(frame: FrameLayout) {
        // before Android 11 the system already keeps apps clear of the bars
        if (Build.VERSION.SDK_INT < 30) return
        frame.setOnApplyWindowInsetsListener { view, insets ->
            val bars =
                insets.getInsets(
                    WindowInsets.Type.systemBars() or
                        WindowInsets.Type.displayCutout() or
                        WindowInsets.Type.ime()
                )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        }
    }

    /**
     * Answers a request for the app's own files from assets/www, with the types a module script and
     * WebAssembly need.
     */
    private fun serveAsset(uri: Uri): WebResourceResponse? {
        if (uri.host != HOST) return null
        val path = uri.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
        return try {
            val type =
                when (path.substringAfterLast('.', "").lowercase()) {
                    "html" -> "text/html"
                    "js",
                    "mjs" -> "text/javascript"
                    "css" -> "text/css"
                    "json" -> "application/json"
                    "wasm" -> "application/wasm"
                    "png" -> "image/png"
                    "webp" -> "image/webp"
                    "svg" -> "image/svg+xml"
                    else -> "application/octet-stream"
                }
            WebResourceResponse(
                type,
                if (type.startsWith("text/") || type == "application/json") "utf-8" else null,
                200,
                "OK",
                mapOf("Cache-Control" to "no-cache"),
                assets.open("www/$path"),
            )
        } catch (e: FileNotFoundException) {
            WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0)),
            )
        }
    }

    /**
     * What the page can ask the phone to do. The page checks that this object exists before it uses
     * it.
     */
    inner class Bridge {
        /**
         * The page's colours at its top and bottom edge, for the strips behind the status and
         * navigation bars, and whether the signs on them are light (src/ui/parts/edgeColours.js).
         */
        @JavascriptInterface
        fun setEdges(top: String?, topDark: Boolean, bottom: String?, bottomDark: Boolean) {
            val (t, b) =
                try {
                    android.graphics.Color.parseColor(top) to
                        android.graphics.Color.parseColor(bottom)
                } catch (e: IllegalArgumentException) {
                    android.util.Log.w("WebApp", "setEdges: not a colour: $top $bottom")
                    return
                }
            runOnUiThread {
                window.setBackgroundDrawable(TwoColours(t, b))
                window.statusBarColor = t
                window.navigationBarColor = b
                if (Build.VERSION.SDK_INT < 30) return@runOnUiThread
                val status = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                val nav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                window.insetsController?.setSystemBarsAppearance(
                    (if (topDark) 0 else status) or (if (bottomDark) 0 else nav),
                    status or nav,
                )
            }
        }

        // ---- signing and the wrapped storage key (docs/development/BRIDGE_SIGNING.md). Every
        // method answers with a JSON string and never throws to the page. ----
        @JavascriptInterface fun ensureSigningKey(): String = crypto.ensureSigningKey()

        @JavascriptInterface
        fun signDeclaration(canonicalBase64: String?): String =
            crypto.signDeclaration(canonicalBase64)

        @JavascriptInterface fun signingKeyStatus(): String = crypto.signingKeyStatus()

        @JavascriptInterface fun ensureStateWrapKey(): String = crypto.ensureStateWrapKey()

        @JavascriptInterface
        fun wrapDataKey(plainKeyBase64: String?): String = crypto.wrapDataKey(plainKeyBase64)

        @JavascriptInterface
        fun unwrapDataKey(wrappedBase64: String?): String = crypto.unwrapDataKey(wrappedBase64)

        /**
         * The cameras' lenses, numbers only, for the ground plane of the broad jump: for each
         * camera its facing ("front", "back" or "other"), its focal lengths (mm) and its sensor's
         * physical size (mm). JSON, e.g. [{"facing":"back","focalMm":[4.7],"sensorMm":[6.4,4.8]}].
         * Nothing of the picture is read. An error gives "[]" and the page uses the typical value.
         */
        @JavascriptInterface
        fun cameraLenses(): String =
            try {
                val cm =
                    getSystemService(android.content.Context.CAMERA_SERVICE)
                        as android.hardware.camera2.CameraManager
                val out = org.json.JSONArray()
                for (id in cm.cameraIdList) {
                    val ch = cm.getCameraCharacteristics(id)
                    val facing =
                        when (ch.get(android.hardware.camera2.CameraCharacteristics.LENS_FACING)) {
                            android.hardware.camera2.CameraCharacteristics.LENS_FACING_FRONT ->
                                "front"
                            android.hardware.camera2.CameraCharacteristics.LENS_FACING_BACK ->
                                "back"
                            else -> "other"
                        }
                    val f =
                        ch.get(
                            android.hardware.camera2.CameraCharacteristics
                                .LENS_INFO_AVAILABLE_FOCAL_LENGTHS
                        ) ?: continue
                    val size =
                        ch.get(
                            android.hardware.camera2.CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE
                        ) ?: continue
                    out.put(
                        org.json.JSONObject().apply {
                            put("id", id)
                            put("facing", facing)
                            put(
                                "focalMm",
                                org.json.JSONArray().apply { f.forEach { put(it.toDouble()) } },
                            )
                            put(
                                "sensorMm",
                                org.json.JSONArray().apply {
                                    put(size.width.toDouble())
                                    put(size.height.toDouble())
                                },
                            )
                        }
                    )
                }
                out.toString()
            } catch (e: Exception) {
                android.util.Log.w("BFA", "CAMERA_LENSES_FAILED: ${e.message}")
                "[]"
            }

        /** Opens the system print screen for the report; "Save as PDF" there makes the file. */
        @JavascriptInterface
        fun print() {
            runOnUiThread {
                val pm = getSystemService(PRINT_SERVICE) as PrintManager
                pm.print(
                    "Battery Fitness report",
                    web.createPrintDocumentAdapter("Battery_Fitness_report"),
                    PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build(),
                )
            }
        }

        /** Saves a file (a video, the scale photo, the consent PDF) to the Downloads folder. */
        @JavascriptInterface
        fun saveFile(name: String, mime: String, base64: String): Boolean =
            try {
                val values =
                    ContentValues().apply {
                        put(
                            MediaStore.Downloads.DISPLAY_NAME,
                            name.replace(Regex("[^A-Za-z0-9._-]"), "_"),
                        )
                        put(
                            MediaStore.Downloads.MIME_TYPE,
                            mime.ifEmpty { "application/octet-stream" },
                        )
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                val uri =
                    contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
                contentResolver.openOutputStream(uri)!!.use {
                    it.write(Base64.decode(base64, Base64.DEFAULT))
                }
                runOnUiThread {
                    Toast.makeText(
                            this@WebAppActivity,
                            "Saved to Downloads: $name",
                            Toast.LENGTH_LONG,
                        )
                        .show()
                }
                true
            } catch (e: Exception) {
                false
            }
    }

    override fun onRequestPermissionsResult(
        code: Int,
        permissions: Array<out String>,
        results: IntArray,
    ) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code == REQ_LOCATION) {
            val geo = pendingGeo ?: return
            pendingGeo = null
            geo.second.invoke(
                geo.first,
                results.firstOrNull() == PackageManager.PERMISSION_GRANTED,
                false,
            )
            return
        }
        if (code != REQ_CAMERA) return
        val req = pendingCamera ?: return
        pendingCamera = null
        if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED)
            req.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        else req.deny()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_FILE) {
            fileCallback?.onReceiveValue(
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            )
            fileCallback = null
        }
    }

    // The web app pushes its own history entries (sheets, screens), so the back button walks them
    // before leaving.
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // The page knows where its Back goes; the WebView's own history may skip entries that were
        // added without a tap.
        web.evaluateJavascript("window.appBack ? window.appBack() : null") { went ->
            when (went) {
                "true" -> Unit
                "false" -> super.onBackPressed()
                else -> if (web.canGoBack()) web.goBack() else super.onBackPressed()
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private companion object {
        const val HOST = "appassets.androidplatform.net"
        const val REQ_CAMERA = 1
        const val REQ_FILE = 2
        const val REQ_LOCATION = 3
    }
}

/**
 * The window behind the page: one colour behind the status bar, the other behind the navigation
 * bar. From Android 15 the bars have no colour of their own and show this.
 */
private class TwoColours(private val top: Int, private val bottom: Int) :
    android.graphics.drawable.Drawable() {
    private val paint = android.graphics.Paint()

    override fun draw(canvas: android.graphics.Canvas) {
        val b = bounds
        val middle = b.exactCenterY()
        paint.color = top
        canvas.drawRect(b.left.toFloat(), b.top.toFloat(), b.right.toFloat(), middle, paint)
        paint.color = bottom
        canvas.drawRect(b.left.toFloat(), middle, b.right.toFloat(), b.bottom.toFloat(), paint)
    }

    override fun setAlpha(alpha: Int) {
        paint.alpha = alpha
    }

    override fun setColorFilter(filter: android.graphics.ColorFilter?) {
        paint.colorFilter = filter
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = android.graphics.PixelFormat.OPAQUE
}
