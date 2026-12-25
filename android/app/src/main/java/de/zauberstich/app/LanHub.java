package de.zauberstich.app;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Vermittler für das Spielen ohne Internet: verteilt Nachrichten an alle, die ein Thema abonniert haben, hebt das jeweils
 * letzte Aufzuhebende je Thema auf und verschickt den letzten Willen, wenn ein Gerät verschwindet. Dasselbe tun online die
 * MQTT-Vermittler. Er kennt nur verschlüsselte Texte: Karten und Züge kann er nicht lesen.
 *
 * Nachrichten sind Texte mit einem Buchstaben vorn:
 *   I<Kennung>          dieses Gerät; eine neue Verbindung löst die alte derselben Kennung ab
 *   W<Thema>\n<Text>    letzter Wille
 *   S<Thema>            abonnieren (am Ende /+ für alles eine Ebene darunter)
 *   P<Thema>\n<Text>    an alle anderen
 *   R<Thema>\n<Text>    ebenso, und für später aufheben (leerer Text: vergessen)
 * An die Geräte: H<Kennung des Vermittlers>, dann P und R wie oben, dazwischen T als Lebenszeichen.
 */
final class LanHub {
    static final int MAX_TEXT = 700_000;
    static final int MAX_TOPIC = 200;
    static final int MAX_KEPT = 300;
    static final long MAX_KEPT_CHARS = 8_000_000L;
    static final int MAX_SUBS = 60;

    abstract static class Client {
        final Set<String> subs = new HashSet<>();
        /** Die Seite des Spielleiters. Nur sie darf den Schlüssel zum Raum hinterlegen (Themen auf /key). */
        boolean owner;
        String id;
        String willTopic;
        String willText;

        /** Darf nicht warten: Die Nachricht wird nur eingereiht. */
        abstract void send(String msg);

        abstract void close();
    }

    private final String name;
    private final Set<Client> clients = new LinkedHashSet<>();
    private final Map<String, String> kept = new LinkedHashMap<>();
    private long keptChars;

    LanHub(String name) {
        this.name = name;
    }

    synchronized void join(Client c) {
        clients.add(c);
        c.send("H" + name);
    }

    synchronized int size() {
        return clients.size();
    }

    synchronized void tick() {
        for (Client c : clients) c.send("T");
    }

    synchronized void leave(Client c) {
        if (!clients.remove(c) || c.willTopic == null) return;
        spread(null, c.willTopic, "P" + c.willTopic + "\n" + c.willText);
    }

    /** false: Das Gerät hält sich nicht an die Regeln, die Verbindung gehört beendet. */
    synchronized boolean take(Client c, String msg) {
        if (!clients.contains(c)) return true;
        if (msg.isEmpty() || msg.length() > MAX_TEXT) return false;
        char op = msg.charAt(0);
        int cut = msg.indexOf('\n');
        String topic = cut < 0 ? msg.substring(1) : msg.substring(1, cut);
        if (topic.isEmpty() || topic.length() > MAX_TOPIC) return false;
        String text = cut < 0 ? "" : msg.substring(cut + 1);
        if (op != 'S' && !c.owner && topic.endsWith("/key")) return true;
        switch (op) {
            case 'I':
                replace(c, topic);
                return true;
            case 'W':
                c.willTopic = topic;
                c.willText = text;
                return true;
            case 'S':
                if (c.subs.size() >= MAX_SUBS) return false;
                if (!c.subs.add(topic)) return true;
                for (Map.Entry<String, String> e : kept.entrySet()) {
                    if (matches(topic, e.getKey())) c.send("R" + e.getKey() + "\n" + e.getValue());
                }
                return true;
            case 'R':
                keep(topic, text);
                spread(c, topic, msg);
                return true;
            case 'P':
                spread(c, topic, msg);
                return true;
            default:
                return false;
        }
    }

    // Nach einem Funkloch meldet sich das Gerät neu, bevor die alte Verbindung als tot auffällt: Die alte geht still.
    private void replace(Client c, String id) {
        c.id = id;
        Client old = null;
        for (Client x : clients) if (x != c && id.equals(x.id)) old = x;
        if (old == null) return;
        clients.remove(old);
        old.close();
    }

    private void keep(String topic, String text) {
        String was = kept.get(topic);
        long size = keptChars - (was == null ? 0 : was.length()) + text.length();
        if (text.isEmpty()) {
            kept.remove(topic);
        } else {
            if (size > MAX_KEPT_CHARS || (was == null && kept.size() >= MAX_KEPT)) return;
            kept.put(topic, text);
        }
        keptChars = size;
    }

    private void spread(Client from, String topic, String msg) {
        for (Client x : clients) {
            if (x == from) continue;
            for (String s : x.subs) {
                if (matches(s, topic)) {
                    x.send(msg);
                    break;
                }
            }
        }
    }

    static boolean matches(String sub, String topic) {
        if (sub.equals(topic)) return true;
        if (!sub.endsWith("/+")) return false;
        int n = sub.length() - 1;
        return topic.length() > n && topic.startsWith(sub.substring(0, n)) && topic.indexOf('/', n) < 0;
    }
}
