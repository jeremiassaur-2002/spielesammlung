package de.zauberstich.app;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Startet den Server der Android-App am Computer, zum Testen (siehe tools/lan.mjs): LanProbe <Ordner der App> <Anschluss>.
 * Standard-Ein- und -Ausgabe stehen für die Seite des Spielleiters: eine Nachricht je Zeile, Zeilenumbrüche als \n.
 */
final class LanProbe {
    public static void main(String[] a) throws Exception {
        Path root = Paths.get(a[0]).toRealPath();
        LanServer s = new LanServer(p -> {
            Path f = root.resolve(p);
            return Files.isRegularFile(f) ? Files.readAllBytes(f) : null;
        });
        int port = s.start(Integer.parseInt(a[1]));
        PrintStream out = new PrintStream(System.out, true, "UTF-8");
        out.println("!" + port);
        LanHub.Client me = new LanHub.Client() {
            @Override
            void send(String msg) {
                synchronized (out) {
                    out.println(msg.replace("\\", "\\\\").replace("\n", "\\n"));
                }
            }

            @Override
            void close() {
                // die eigene Seite bleibt verbunden
            }
        };
        me.owner = true;
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        for (String l; (l = in.readLine()) != null; ) {
            if (l.equals("!join")) {
                s.hub.leave(me);
                me.subs.clear();
                s.hub.join(me);
            } else if (l.equals("!stop")) {
                s.stop();
            } else {
                StringBuilder t = new StringBuilder();
                for (int i = 0; i < l.length(); i++) {
                    char c = l.charAt(i);
                    if (c == '\\' && i + 1 < l.length()) c = l.charAt(++i) == 'n' ? '\n' : '\\';
                    t.append(c);
                }
                s.hub.take(me, t.toString());
            }
        }
        s.stop();
    }
}
