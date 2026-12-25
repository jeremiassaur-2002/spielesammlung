package de.zauberstich.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Hülle um die Spielseite auf GitHub Pages: Updates kommen über die Seite, ohne Neuinstallation. */
public class MainActivity extends Activity {
    static final String HOME = "https://jeremiassaur-2002.github.io/spielesammlung/";
    static final String HOST = "jeremiassaur-2002.github.io";

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(0xFF1A5238);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " ZauberstichApp/1");
        web.addJavascriptInterface(new Bridge(), "ZstAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost()) || "file".equals(u.getScheme())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) {
                    // kein Browser installiert
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) view.loadUrl("file:///android_asset/offline.html");
            }
        });
        setContentView(web);
        web.loadUrl(urlFrom(getIntent()));
    }

    private static String urlFrom(Intent i) {
        if (i != null && i.getData() != null && HOST.equals(i.getData().getHost())) return i.getData().toString();
        return HOME;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getData() != null) web.loadUrl(urlFrom(intent));
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.zstBack ? window.zstBack() : false)", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }

    /** Für den Einladen-Knopf der Seite: öffnet das Android-Teilen-Menü. */
    class Bridge {
        @JavascriptInterface
        public void share(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, "Einladen");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                startActivity(chooser);
            } catch (Exception ignored) {
                // nichts zum Teilen vorhanden
            }
        }
    }
}
