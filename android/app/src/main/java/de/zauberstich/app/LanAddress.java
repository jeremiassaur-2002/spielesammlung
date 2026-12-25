package de.zauberstich.app;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Unter welchen Adressen erreichen die anderen dieses Handy? Der eigene Hotspot zuerst, dann das WLAN. */
final class LanAddress {
    static final class Net {
        final String iface;
        final String ip;

        Net(String iface, String ip) {
            this.iface = iface.toLowerCase(Locale.ROOT);
            this.ip = ip;
        }
    }

    static List<Net> all() {
        List<Net> out = new ArrayList<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) out.add(new Net(n.getName(), a.getHostAddress()));
                }
            }
        } catch (SocketException | NullPointerException ignored) {
            // ohne Netz gibt es auch keine Adressen
        }
        return out;
    }

    /** before: Adressen vor dem Öffnen des Hotspots; was neu dazukam, ist er. */
    static List<String> pick(List<Net> now, List<Net> before) {
        List<Net> list = new ArrayList<>();
        for (Net n : now) if (rank(n.iface) < 9) list.add(n);
        Collections.sort(list, (a, b) -> Integer.compare(order(a, before), order(b, before)));
        List<String> out = new ArrayList<>();
        for (Net n : list) if (!out.contains(n.ip)) out.add(n.ip);
        return out;
    }

    static boolean fresh(List<Net> now, List<Net> before) {
        for (Net n : now) if (rank(n.iface) < 9 && !has(before, n.ip)) return true;
        return false;
    }

    private static int order(Net n, List<Net> before) {
        return rank(n.iface) + (before != null && has(before, n.ip) ? 10 : 0);
    }

    private static boolean has(List<Net> list, String ip) {
        for (Net n : list) if (n.ip.equals(ip)) return true;
        return false;
    }

    // Die Namen unterscheiden sich je Hersteller. Mobilfunk und VPN erreichen die anderen Handys nie.
    private static int rank(String name) {
        if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("softap")) return 0;
        if (name.matches("wlan[1-9]")) return 1;
        if (name.startsWith("wlan")) return 2;
        if (name.startsWith("eth")) return 3;
        if (name.startsWith("bt-pan") || name.startsWith("rndis") || name.startsWith("usb") || name.startsWith("ncm")) return 5;
        if (name.matches("(rmnet|ccmni|pdp|ppp|tun|tap|clat|v4-|dummy|wwan|seth|p2p|ipsec|wg).*")) return 9;
        return 4;
    }
}
