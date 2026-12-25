package de.zauberstich.app;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Kleiner Webserver auf dem Handy des Spielleiters: Er liefert die Spielseite an die Handys im selben WLAN aus und verbindet
 * sie über WebSocket mit dem Vermittler ({@link LanHub}). Ohne Android-Klassen, damit er sich am Computer testen lässt.
 */
final class LanServer {
    /** Dateien der App; null, wenn es die Datei nicht gibt. */
    interface Files {
        byte[] read(String path) throws IOException;
    }

    static final String SOCKET_PATH = "/lan";
    private static final int MAX_SOCKETS = 160;
    private static final int MAX_PER_ADDRESS = 30;
    private static final int MAX_PLAYERS = 40;
    private static final int IDLE_MS = 15_000;
    private static final int SILENT_MS = 35_000;
    private static final int PING_MS = 10_000;
    private static final int MAX_FRAME = LanHub.MAX_TEXT * 4;
    private static final long MAX_BACKLOG = 12_000_000L;
    private static final Charset UTF8 = StandardCharsets.UTF_8;
    // Nur Aufrufe über die Adresse selbst: Eine fremde Seite kann sich so nicht über einen Namen einschleichen.
    private static final Pattern HOST = Pattern.compile("(\\d{1,3}(\\.\\d{1,3}){3}|localhost)(:\\d{1,5})?");
    private static final Pattern PATH = Pattern.compile("(/[A-Za-z0-9_-][A-Za-z0-9._-]*)+");

    private final Files files;
    final LanHub hub;
    private final Set<Socket> sockets = ConcurrentHashMap.newKeySet();
    private final Set<Peer> peers = ConcurrentHashMap.newKeySet();
    private volatile ServerSocket server;

    LanServer(Files files) {
        this.files = files;
        byte[] b = new byte[8];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x));
        hub = new LanHub(s.toString());
    }

    /** Öffnet den gewünschten Anschluss oder, wenn er belegt ist, einen der nächsten. Liefert die Nummer. */
    int start(int port) throws IOException {
        IOException last = null;
        for (int i = 0; i < 10; i++) {
            ServerSocket s = new ServerSocket();
            s.setReuseAddress(true);
            try {
                s.bind(new InetSocketAddress(port == 0 ? 0 : port + i), 64);
            } catch (IOException e) {
                s.close();
                last = e;
                continue;
            }
            server = s;
            daemon("lan-accept", () -> accept(s));
            daemon("lan-ping", () -> ping(s));
            return s.getLocalPort();
        }
        throw last;
    }

    void stop() {
        ServerSocket s = server;
        server = null;
        if (s != null) quiet(s);
        for (Socket x : sockets) quiet(x);
    }

    private static void daemon(String name, Runnable r) {
        Thread t = new Thread(r, name);
        t.setDaemon(true);
        t.start();
    }

    private static void quiet(java.io.Closeable c) {
        try {
            c.close();
        } catch (IOException ignored) {
            // schon zu
        }
    }

    private void accept(ServerSocket s) {
        while (!s.isClosed()) {
            Socket c;
            try {
                c = s.accept();
            } catch (IOException e) {
                if (s.isClosed()) return;
                continue;
            }
            int same = 0;
            for (Socket x : sockets) if (c.getInetAddress().equals(x.getInetAddress())) same++;
            if (sockets.size() >= MAX_SOCKETS || (same >= MAX_PER_ADDRESS && !c.getInetAddress().isLoopbackAddress())) {
                quiet(c);
                continue;
            }
            sockets.add(c);
            daemon("lan-client", () -> {
                try {
                    serve(c);
                } catch (IOException | RuntimeException ignored) {
                    // Verbindung weg oder unsinnige Anfrage
                } finally {
                    sockets.remove(c);
                    quiet(c);
                }
            });
        }
    }

    private void ping(ServerSocket s) {
        while (!s.isClosed()) {
            try {
                Thread.sleep(PING_MS);
            } catch (InterruptedException e) {
                return;
            }
            for (Peer p : peers) p.enqueue(frame(9, new byte[0]));
            hub.tick();
        }
    }

    // ---------- HTTP ----------

    private void serve(Socket c) throws IOException {
        c.setTcpNoDelay(true);
        c.setSoTimeout(IDLE_MS);
        InputStream in = new BufferedInputStream(c.getInputStream(), 16384);
        OutputStream out = c.getOutputStream();
        while (true) {
            String line = readLine(in);
            if (line == null) return;
            String[] rq = line.split(" ");
            Map<String, String> head = new HashMap<>();
            for (int i = 0; ; i++) {
                String h = readLine(in);
                if (h == null || i > 80) return;
                if (h.isEmpty()) break;
                int k = h.indexOf(':');
                if (k > 0) head.put(h.substring(0, k).trim().toLowerCase(Locale.ROOT), h.substring(k + 1).trim());
            }
            String host = head.get("host");
            if (rq.length != 3 || host == null || !HOST.matcher(host).matches()) {
                answer(out, "400 Bad Request", null, null, false, true);
                return;
            }
            boolean headOnly = rq[0].equals("HEAD");
            if (!headOnly && !rq[0].equals("GET")) {
                answer(out, "405 Method Not Allowed", null, null, false, true);
                return;
            }
            int q = rq[1].indexOf('?');
            String path = q < 0 ? rq[1] : rq[1].substring(0, q);
            if (path.equals(SOCKET_PATH)) {
                upgrade(c, in, out, head, host);
                return;
            }
            boolean close = "close".equalsIgnoreCase(head.get("connection"));
            byte[] body = null;
            if (path.equals("/")) path = "/index.html";
            if (PATH.matcher(path).matches()) body = files.read(path.substring(1));
            if (body == null) {
                answer(out, "404 Not Found", null, null, headOnly, close);
            } else {
                if (path.equals("/index.html")) body = page(body, host);
                // Mit Versionsstempel (?v=) ändert sich eine Datei nie mehr, nur die Namensdatei darf das.
                answer(out, "200 OK", type(path) + "\r\nCache-Control: " + (q >= 0 && !path.equals("/src/namen.js") ? "max-age=31536000, immutable" : "no-store"), body, headOnly, close);
            }
            if (close) return;
        }
    }

    /** Die Startseite bekommt den Merker „vom Handy des Spielleiters“ und darf sich mit genau dieser Adresse verbinden. */
    static byte[] page(byte[] html, String host) {
        String s = new String(html, UTF8);
        s = s.replaceFirst("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n<meta name=\"zst-lan\" content=\"1\">");
        s = s.replaceFirst("connect-src 'self'", "connect-src 'self' ws://" + host);
        return s.getBytes(UTF8);
    }

    private static void answer(OutputStream out, String status, String type, byte[] body, boolean headOnly, boolean close) throws IOException {
        byte[] b = body == null ? status.getBytes(UTF8) : body;
        String h = "HTTP/1.1 " + status + "\r\nContent-Type: " + (type == null ? "text/plain; charset=utf-8" : type)
            + "\r\nContent-Length: " + b.length + "\r\nX-Content-Type-Options: nosniff\r\nConnection: " + (close ? "close" : "keep-alive") + "\r\n\r\n";
        ByteArrayOutputStream all = new ByteArrayOutputStream(h.length() + b.length);
        all.write(h.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly) all.write(b);
        all.writeTo(out);
        out.flush();
    }

    static String type(String path) {
        String e = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (e) {
            case "html": return "text/html; charset=utf-8";
            case "js": case "mjs": return "text/javascript; charset=utf-8";
            case "css": return "text/css; charset=utf-8";
            case "json": case "webmanifest": return "application/json; charset=utf-8";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "mp3": return "audio/mpeg";
            case "mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }

    private static String readLine(InputStream in) throws IOException {
        StringBuilder s = new StringBuilder();
        while (true) {
            int b;
            try {
                b = in.read();
            } catch (SocketTimeoutException e) {
                return null;
            }
            if (b < 0) return null;
            if (b == '\n') {
                int n = s.length();
                if (n > 0 && s.charAt(n - 1) == '\r') s.setLength(n - 1);
                return s.toString();
            }
            if (s.length() >= 8192) return null;
            s.append((char) b);
        }
    }

    // ---------- WebSocket ----------

    private void upgrade(Socket c, InputStream in, OutputStream out, Map<String, String> head, String host) throws IOException {
        String key = head.get("sec-websocket-key");
        // Nur die Seite, die dieser Server selbst ausliefert, darf mitreden.
        if (key == null || !"websocket".equalsIgnoreCase(head.get("upgrade")) || !("http://" + host).equalsIgnoreCase(head.get("origin"))) {
            answer(out, "403 Forbidden", null, null, false, true);
            return;
        }
        if (peers.size() >= MAX_PLAYERS) {
            answer(out, "503 Service Unavailable", null, null, false, true);
            return;
        }
        String accept;
        try {
            accept = base64(MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.flush();
        c.setSoTimeout(SILENT_MS);
        Peer p = new Peer(c, out);
        peers.add(p);
        daemon("lan-write", p::write);
        hub.join(p);
        try {
            listen(p, in);
        } finally {
            peers.remove(p);
            hub.leave(p);
            p.close();
        }
    }

    private final class Peer extends LanHub.Client {
        private final Socket socket;
        private final OutputStream out;
        private final LinkedBlockingQueue<byte[]> queue = new LinkedBlockingQueue<>();
        private final AtomicLong waiting = new AtomicLong();
        private double budget = 3000;
        private long last = System.nanoTime();

        Peer(Socket socket, OutputStream out) {
            this.socket = socket;
            this.out = out;
        }

        @Override
        void send(String msg) {
            enqueue(frame(1, msg.getBytes(UTF8)));
        }

        void enqueue(byte[] f) {
            // Wer nicht mehr mitliest, darf die anderen nicht aufhalten.
            if (waiting.addAndGet(f.length) > MAX_BACKLOG) close();
            else queue.add(f);
        }

        @Override
        void close() {
            quiet(socket);
            queue.add(new byte[0]);
        }

        void write() {
            try {
                while (!socket.isClosed()) {
                    byte[] f = queue.take();
                    if (f.length == 0) break;
                    out.write(f);
                    waiting.addAndGet(-f.length);
                }
            } catch (IOException | InterruptedException ignored) {
                // Verbindung weg
            }
            quiet(socket);
        }

        /** Höchstens 500 Nachrichten je Sekunde im Schnitt, kurz auch deutlich mehr. */
        boolean calm() {
            long now = System.nanoTime();
            budget = Math.min(3000, budget + (now - last) / 2_000_000.0);
            last = now;
            budget -= 1;
            return budget >= 0;
        }
    }

    private void listen(Peer p, InputStream in) throws IOException {
        ByteArrayOutputStream part = null;
        while (true) {
            int b0 = need(in);
            int b1 = need(in);
            int op = b0 & 15;
            boolean fin = (b0 & 128) != 0;
            long n = b1 & 127;
            if ((b0 & 112) != 0 || (b1 & 128) == 0) return; // Browser verschleiern immer
            if (n == 126) n = (need(in) << 8) | need(in);
            else if (n == 127) {
                n = 0;
                for (int i = 0; i < 8; i++) n = (n << 8) | need(in);
            }
            if (n < 0 || n > MAX_FRAME || (op >= 8 && (n > 125 || !fin))) return;
            byte[] mask = fill(in, new byte[4]);
            byte[] data = fill(in, new byte[(int) n]);
            for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
            if (op == 8) {
                p.enqueue(frame(8, data.length >= 2 ? new byte[] {data[0], data[1]} : new byte[0]));
                return;
            }
            if (op == 9) p.enqueue(frame(10, data));
            if (op >= 8) continue;
            if (op == 2 || (op == 0) == (part == null)) return;
            if (part == null) {
                if (fin) {
                    if (!p.calm() || !hub.take(p, text(data))) return;
                    continue;
                }
                part = new ByteArrayOutputStream();
            }
            if (part.size() + data.length > MAX_FRAME) return;
            part.write(data, 0, data.length);
            if (fin) {
                byte[] whole = part.toByteArray();
                part = null;
                if (!p.calm() || !hub.take(p, text(whole))) return;
            }
        }
    }

    private static String text(byte[] data) throws CharacterCodingException {
        return UTF8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(data)).toString();
    }

    private static int need(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("zu");
        return b;
    }

    private static byte[] fill(InputStream in, byte[] a) throws IOException {
        for (int i = 0; i < a.length; ) {
            int k = in.read(a, i, a.length - i);
            if (k < 0) throw new IOException("zu");
            i += k;
        }
        return a;
    }

    static byte[] frame(int op, byte[] data) {
        int n = data.length;
        int h = n < 126 ? 2 : n < 65536 ? 4 : 10;
        byte[] f = new byte[h + n];
        f[0] = (byte) (128 | op);
        if (h == 2) f[1] = (byte) n;
        else {
            f[1] = (byte) (h == 4 ? 126 : 127);
            long x = n;
            for (int i = h - 1; i > 1; i--) {
                f[i] = (byte) x;
                x >>= 8;
            }
        }
        System.arraycopy(data, 0, f, h, n);
        return f;
    }

    // java.util.Base64 gibt es auf Android erst ab 8.0.
    static String base64(byte[] a) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < a.length; i += 3) {
            int x = (a[i] & 255) << 16 | (i + 1 < a.length ? (a[i + 1] & 255) << 8 : 0) | (i + 2 < a.length ? a[i + 2] & 255 : 0);
            s.append(abc.charAt(x >> 18)).append(abc.charAt(x >> 12 & 63));
            s.append(i + 1 < a.length ? abc.charAt(x >> 6 & 63) : '=').append(i + 2 < a.length ? abc.charAt(x & 63) : '=');
        }
        return s.toString();
    }
}
