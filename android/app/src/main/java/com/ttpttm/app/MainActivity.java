package com.ttpttm.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Hosts the bundled, offline-capable ledger on a secure, local HTTPS origin. */
public final class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String PAGE = "https://" + HOST + "/assets/index.html";
    private static final int PICK_DOCUMENT = 501, SAVE_DOCUMENT = 502;
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingExport;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(18, 63, 56));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return insets;
            });
            root.post(() -> {
                if (getWindow().getInsetsController() != null) getWindow().getInsetsController().setSystemBarsAppearance(0,
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            });
        } else root.setFitsSystemWindows(true);

        webView = new WebView(this);
        webView.setId(View.generateViewId());
        webView.setBackgroundColor(Color.rgb(244, 246, 242));
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        root.requestApplyInsets();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setSafeBrowsingEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (HOST.equals(uri.getHost())) {
                    String path = uri.getPath();
                    if (!"https".equals(uri.getScheme()) || !"GET".equals(request.getMethod()) || path == null || !allowedAsset(path)) {
                        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
                    }
                    return loader.shouldInterceptRequest(uri);
                }
                return super.shouldInterceptRequest(view, request);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Never expose the Android bridge to remote pages, popups, or frames.
                if (!request.isForMainFrame()) return true;
                Uri uri = request.getUrl();
                return !("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && "/assets/index.html".equals(uri.getPath()));
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(intent, PICK_DOCUMENT);
                } catch (Exception error) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    notifyUser("No document picker is available.");
                }
                return true;
            }
        });
        webView.addJavascriptInterface(new AndroidBridge(), "TTPTTMAndroid");
        webView.loadUrl(PAGE);
    }

    private static boolean allowedAsset(String path) {
        return path.equals("/assets/index.html") || path.equals("/assets/app.js") || path.equals("/assets/ledger.js") ||
                path.equals("/assets/native.js") || path.equals("/assets/styles.css") || path.equals("/assets/icon.png") ||
                path.equals("/assets/manifest.webmanifest") || path.equals("/assets/sw.js");
    }

    private final class AndroidBridge {
        @JavascriptInterface public void copyText(String text) {
            if (text == null || text.length() > 1_000_000) return;
            runOnUiThread(() -> {
                ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard != null) {
                    clipboard.setPrimaryClip(ClipData.newPlainText("TTPTTM", text));
                    if (Build.VERSION.SDK_INT < 33) notifyUser("Copied to clipboard");
                }
            });
        }

        @JavascriptInterface public void saveExport(String name, String text, String mime) {
            if (name == null || text == null || text.length() > 12_000_000 || !name.matches("[A-Za-z0-9_.-]{1,180}") ||
                    !("application/json".equals(mime) || "text/csv;charset=utf-8".equals(mime))) {
                runOnUiThread(() -> notifyUser("Unable to export this file.")); return;
            }
            runOnUiThread(() -> {
                if (pendingExport != null) { notifyUser("Finish saving the previous file first."); return; }
                pendingExport = text.getBytes(StandardCharsets.UTF_8);
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.setType(mime.startsWith("text/csv") ? "text/csv" : "application/json");
                save.putExtra(Intent.EXTRA_TITLE, name);
                save.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                try { startActivityForResult(save, SAVE_DOCUMENT); }
                catch (Exception e) { pendingExport = null; notifyUser("No document saver is available."); }
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_DOCUMENT && fileCallback != null) {
            Uri[] uris = WebChromeClient.FileChooserParams.parseResult(result, data);
            if (uris != null) {
                for (Uri uri : uris) if (!"content".equals(uri.getScheme())) { uris = null; break; }
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        } else if (request == SAVE_DOCUMENT) {
            byte[] bytes = pendingExport;
            pendingExport = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            Uri target = data.getData();
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                    if (out == null) throw new IllegalStateException("No output stream");
                    out.write(bytes);
                    runOnUiThread(() -> notifyUser("File exported successfully"));
                } catch (Exception e) { runOnUiThread(() -> notifyUser("Could not save file. Please try again.")); }
            }, "ttpttm-export").start();
        }
    }
    private void notifyUser(String message) { Toast.makeText(this, message, Toast.LENGTH_SHORT).show(); }
    WebView ledgerView() { return webView; }

    @Override public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        webView.evaluateJavascript("typeof window.ttpttmBack === 'function' && window.ttpttmBack()", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = null;
        pendingExport = null;
        if (webView != null) {
            webView.removeJavascriptInterface("TTPTTMAndroid");
            if (webView.getParent() instanceof FrameLayout) ((FrameLayout) webView.getParent()).removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
