package com.gnrmadlab42.spatialfocussanctuary

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.platform.containers.LocalSpatialNavigator

/**
 * Primary PICO OS 6 Spatial UI panel hosting the Three.js WebXR stage
 * alongside a companion Spatial WindowContainer control panel.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SpatialStageScreen() {
    val navigator = LocalSpatialNavigator.current
    PicoTheme {
        AndroidView(
            factory = { context ->
                val assetLoader = WebViewAssetLoader.Builder()
                    .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
                    .build()

                WebView(context).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView,
                            request: WebResourceRequest
                        ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)
                    }
                    loadUrl("https://appassets.androidplatform.net/assets/index.html")
                }
            }
        )
        // Reference navigator so companion panel can be opened from PICO spatial chrome
        val _navReady = navigator != null
    }
}

@Composable
fun SpatialControlsPanel() {
    PicoTheme {
        Text(text = "Spatial Focus Sanctuary — 3D HRTF Spatial Ambient Sound & Focus Timer")
    }
}
