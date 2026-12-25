package de.zauberstich.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Hülle um die Spielseite. Die Seite liegt als Kopie in der App ({@link AppFiles}) und läuft unter ihrer Internetadresse, also
 * mit demselben Speicher (Name, Archiv) wie bisher. Ist Netz da, holt die App neue Fassungen von selbst.
 */
public class MainActivity extends Activity {
    static final String HOME = "https://jeremiassaur-2002.github.io/spielesammlung/";
    static final String HOST = "jeremiassaur-2002.github.io";
    static final String PATH = "/spielesammlung/";
    private static final int ASK_HOTSPOT = 1;
    private static final int PICK_FILE = 2;

    private static AppFiles files; // einmal je Prozess: zwei Fenster dürfen sich beim Aktualisieren nicht stören
    private static boolean updating;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<String> inbox = new ArrayList<>();
    private WebView web;
    private ValueCallback<Uri[]> picker;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try {
            if (files == null) files = new AppFiles(this::bundled, new File(getFilesDir(), "seite"));
        } catch (IOException e) {
            files = null; // ohne eigene Kopie kommt die Seite wie früher aus dem Netz
        }

        web = new WebView(this);
        web.setBackgroundColor(0xFF1A5238);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " ZauberstichApp/2");
        web.addJavascriptInterface(new Bridge(), "ZstAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        LanHost.get().listen(new LanHost.Listener() {
            @Override
            public void state(String json) {
                main.post(() -> call("zstLanState", json));
            }

            @Override
            public void text(String msg) {
                deliver(msg);
            }
        });
        setContentView(web);
        web.loadUrl(urlFrom(getIntent()));
        update();
    }

    private byte[] bundled(String path) throws IOException {
        try (InputStream in = getAssets().open("www/" + path)) {
            return AppFiles.all(in, 50_000_000);
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    private static String urlFrom(Intent i) {
        if (i != null && i.getData() != null && HOST.equals(i.getData().getHost())) return i.getData().toString();
        return HOME;
    }

    /** Seite des laufenden Offline-Raums, sonst die neueste, die die App hat. */
    private static AppFiles.Copy copy() {
        AppFiles.Copy lan = LanHost.get().files();
        return lan != null ? lan : files == null ? null : files.current();
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest rq) {
            Uri u = rq.getUrl();
            String p = u.getPath();
            AppFiles.Copy c = copy();
            if (c == null || !HOST.equals(u.getHost()) || p == null || !p.startsWith(PATH) || !"GET".equals(rq.getMethod())) return null;
            p = p.equals(PATH) ? "index.html" : p.substring(PATH.length());
            try {
                byte[] data = c.read(p);
                if (data == null) return null;
                String type = LanServer.type(p);
                int cut = type.indexOf(';');
                return new WebResourceResponse(cut < 0 ? type : type.substring(0, cut), cut < 0 ? null : "utf-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(data));
            } catch (IOException e) {
                return null;
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH) && !u.getPath().endsWith(".apk")) return false;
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
    }

    /** Dateiauswahl der Seite, etwa für eigene Bilder in der Meme-Runde. */
    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> back, FileChooserParams params) {
            if (picker != null) picker.onReceiveValue(null);
            picker = back;
            try {
                Intent i = params.createIntent();
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                startActivityForResult(i, PICK_FILE);
                return true;
            } catch (Exception e) {
                picker = null;
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE || picker == null) return;
        Uri[] uris = null;
        if (result == RESULT_OK && data != null && data.getClipData() != null) {
            uris = new Uri[data.getClipData().getItemCount()];
            for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
        } else if (result == RESULT_OK) {
            uris = WebChromeClient.FileChooserParams.parseResult(result, data);
        }
        picker.onReceiveValue(uris);
        picker = null;
    }

    // ---------- Aktualisieren ----------

    private void update() {
        AppFiles f = files;
        if (f == null || !BuildConfig.UPDATES || updating || LanHost.get().up()) return;
        updating = true;
        new Thread(() -> {
            try {
                if (f.update(MainActivity::fetch)) main.post(() -> call("zstUpdated", "null"));
            } catch (IOException | RuntimeException ignored) {
                // kein Netz oder gerade halb veröffentlicht: beim nächsten Start wieder
            } finally {
                updating = false;
            }
        }, "seite").start();
    }

    private static byte[] fetch(String path) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(HOME + path).openConnection();
        try {
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) throw new IOException(path + ": " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                return AppFiles.all(in, 50_000_000);
            }
        } finally {
            c.disconnect();
        }
    }

    // ---------- Seite und App ----------

    /** Ruft window.<name>(<json>) auf, falls die Seite das kennt. */
    private void call(String name, String json) {
        if (web != null) web.evaluateJavascript("window." + name + " && window." + name + "(" + json + ")", null);
    }

    /** Nachrichten gesammelt an die Seite geben: in schnellen Spielen kommen viele auf einmal. */
    private void deliver(String msg) {
        synchronized (inbox) {
            inbox.add(msg);
            if (inbox.size() > 1) return;
        }
        main.post(() -> {
            JSONArray all;
            synchronized (inbox) {
                all = new JSONArray(inbox);
                inbox.clear();
            }
            call("zstLanText", all.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"));
        });
    }

    private void openRoom(String mode, String version) {
        AppFiles.Copy c = files == null ? null : files.current();
        String error = null;
        // Alle müssen dieselbe Fassung haben wie die Seite, die der Spielleiter gerade offen hat.
        if (c == null) error = "server";
        else if (!c.version.equals(version)) error = "fassung";
        if (error != null) {
            call("zstLanState", LanHost.get().state(error));
            return;
        }
        String need = !"hotspot".equals(mode) || Build.VERSION.SDK_INT < 26 ? null
            : Build.VERSION.SDK_INT >= 33 ? Manifest.permission.NEARBY_WIFI_DEVICES : Manifest.permission.ACCESS_FINE_LOCATION;
        if (need != null && checkSelfPermission(need) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(need.equals(Manifest.permission.ACCESS_FINE_LOCATION)
                ? new String[] {need, Manifest.permission.ACCESS_COARSE_LOCATION} : new String[] {need}, ASK_HOTSPOT);
            return;
        }
        LanHost.get().start(this, mode, c);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request != ASK_HOTSPOT) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED && files != null) LanHost.get().start(this, "hotspot", files.current());
        else call("zstLanState", LanHost.get().state("erlaubnis"));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getData() != null) web.loadUrl(urlFrom(intent));
    }

    @Override
    protected void onResume() {
        super.onResume();
        update();
    }

    @Override
    protected void onDestroy() {
        LanHost.get().listen(null);
        if (isFinishing()) LanHost.get().stop();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.zstBack ? window.zstBack() : false)", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }

    /** Was die Seite von der App braucht. Aufrufe kommen nicht im Hauptthread an. */
    class Bridge {
        /** Für den Einladen-Knopf der Seite: öffnet das Android-Teilen-Menü. */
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

        /** Zustand des Offline-Raums als JSON: up, hotspot (geht das hier?), mode, port, ips, ssid, pass. */
        @JavascriptInterface
        public String lanState() {
            return LanHost.get().state(null);
        }

        /** Offline-Raum öffnen („hotspot“ oder „wlan“); die Antwort kommt über window.zstLanState. */
        @JavascriptInterface
        public void lanStart(String mode, String version) {
            main.post(() -> openRoom(mode, version));
        }

        @JavascriptInterface
        public void lanStop() {
            main.post(() -> LanHost.get().stop());
        }

        /** Die Seite des Spielleiters verbindet sich (neu); Nachrichten kommen über window.zstLanText. */
        @JavascriptInterface
        public void lanJoin() {
            LanHost.get().join();
        }

        @JavascriptInterface
        public void lanSend(String msg) {
            LanHost.get().send(msg);
        }
    }
}
