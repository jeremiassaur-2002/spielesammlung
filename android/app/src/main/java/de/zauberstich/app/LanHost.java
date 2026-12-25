package de.zauberstich.app;

import android.annotation.TargetApi;
import android.content.Context;
import android.net.wifi.SoftApConfiguration;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.List;

/** Offline-Raum auf diesem Handy: Hotspot ohne Internet (oder das WLAN, in dem alle schon sind) und der Server dazu. */
final class LanHost {
    interface Listener {
        /** Zustand hat sich geändert. */
        void state(String json);

        /** Nachricht des Vermittlers an die Seite des Spielleiters. */
        void text(String msg);
    }

    private static final int PORT = 8377;
    private static final LanHost ONE = new LanHost();

    /** Der Raum überlebt es, wenn Android den Bildschirm der App neu aufbaut. */
    static LanHost get() {
        return ONE;
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile Listener listener;
    private volatile AppFiles.Copy files;
    private LanServer server;
    private int port;
    private String mode;
    private String ssid;
    private String pass;
    private List<LanAddress.Net> before;
    private WifiManager.LocalOnlyHotspotReservation spot;
    private int round;

    private final LanHub.Client self = new LanHub.Client() {
        @Override
        void send(String msg) {
            Listener l = listener;
            if (l != null) l.text(msg);
        }

        @Override
        void close() {
            // die eigene Seite bleibt verbunden
        }
    };

    {
        self.owner = true;
    }

    void listen(Listener l) {
        listener = l;
    }

    /** Kopie der Seite, die der laufende Raum ausliefert; der Spielleiter nutzt dieselbe. */
    AppFiles.Copy files() {
        return files;
    }

    synchronized boolean up() {
        return server != null;
    }

    static boolean canHotspot() {
        return Build.VERSION.SDK_INT >= 26;
    }

    /** mode: „hotspot“ öffnet einen eigenen, „wlan“ nutzt das Netz, das es schon gibt. Im Hauptthread aufrufen. */
    synchronized void start(Context c, String mode, AppFiles.Copy copy) {
        stop();
        this.mode = mode;
        int mine = ++round;
        before = LanAddress.all();
        LanServer s = new LanServer(copy);
        try {
            port = s.start(PORT);
        } catch (IOException e) {
            fail("server");
            return;
        }
        server = s;
        files = copy;
        if (!"hotspot".equals(mode)) {
            before = null;
            if (LanAddress.pick(LanAddress.all(), null).isEmpty()) fail("wlan");
            else tell(null);
            return;
        }
        if (!canHotspot()) {
            fail("alt");
            return;
        }
        openHotspot(c.getApplicationContext(), mine);
    }

    @TargetApi(26)
    private void openHotspot(Context c, int mine) {
        WifiManager w = (WifiManager) c.getSystemService(Context.WIFI_SERVICE);
        try {
            w.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                @Override
                public void onStarted(WifiManager.LocalOnlyHotspotReservation r) {
                    synchronized (LanHost.this) {
                        if (mine != round) {
                            r.close();
                            return;
                        }
                        spot = r;
                        readLogin(r);
                    }
                    waitForAddress(mine, 0);
                }

                @Override
                public void onStopped() {
                    if (mine == round) fail("weg");
                }

                @Override
                public void onFailed(int reason) {
                    if (mine == round) fail(reason == ERROR_INCOMPATIBLE_MODE ? "belegt" : reason == ERROR_TETHERING_DISALLOWED ? "verboten" : "hotspot");
                }
            }, main);
        } catch (SecurityException e) {
            fail("erlaubnis"); // Berechtigung fehlt oder (bis Android 12) der Standort ist ausgeschaltet
        } catch (RuntimeException e) {
            fail("hotspot");
        }
    }

    @TargetApi(26)
    @SuppressWarnings("deprecation")
    private void readLogin(WifiManager.LocalOnlyHotspotReservation r) {
        if (Build.VERSION.SDK_INT >= 30) {
            SoftApConfiguration s = r.getSoftApConfiguration();
            ssid = s.getSsid();
            pass = s.getPassphrase();
        } else {
            WifiConfiguration k = r.getWifiConfiguration();
            ssid = k == null ? null : k.SSID;
            pass = k == null ? null : k.preSharedKey;
        }
    }

    // Die Adresse des Hotspots steht erst kurz nach dem Start fest.
    private void waitForAddress(int mine, int tries) {
        synchronized (this) {
            if (mine != round) return;
            if (LanAddress.fresh(LanAddress.all(), before) || tries >= 25) {
                tell(null);
                return;
            }
        }
        main.postDelayed(() -> waitForAddress(mine, tries + 1), 200);
    }

    private void fail(String why) {
        stop();
        tell(why);
    }

    synchronized void stop() {
        round++;
        if (server != null) server.stop();
        server = null;
        files = null;
        ssid = null;
        pass = null;
        if (spot != null && Build.VERSION.SDK_INT >= 26) spot.close();
        spot = null;
    }

    private void tell(String error) {
        Listener l = listener;
        if (l != null) l.state(state(error));
    }

    synchronized String state(String error) {
        JSONObject o = new JSONObject();
        try {
            o.put("up", server != null);
            o.put("hotspot", canHotspot());
            // Test-App: Die Seite im Internet ist noch eine andere Fassung, der Link dorthin hilft niemandem.
            if (!BuildConfig.UPDATES) o.put("test", true);
            if (error != null) o.put("error", error);
            if (server != null) {
                o.put("mode", mode);
                o.put("port", port);
                o.put("ips", new JSONArray(LanAddress.pick(LanAddress.all(), before)));
                if (ssid != null) o.put("ssid", ssid);
                if (pass != null) o.put("pass", pass);
            }
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return o.toString();
    }

    synchronized void join() {
        if (server == null) return;
        server.hub.leave(self);
        self.subs.clear();
        self.willTopic = null;
        server.hub.join(self);
    }

    void send(String msg) {
        LanServer s;
        synchronized (this) {
            s = server;
        }
        if (s != null) s.hub.take(self, msg);
    }
}
