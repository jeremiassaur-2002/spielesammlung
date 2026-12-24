package de.zauberstich.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Eigene Kopie der Spielseite, damit die App ohne Internet läuft. Anfangs die mitgelieferte; ist Netz da, holt sie die neueste
 * von der Spielseite. Eine neue Kopie gilt erst, wenn jede Datei da ist und zu ihrer Prüfsumme in files.txt passt. Dateien, bei
 * denen dort „frei“ steht (die Namensdatei), dürfen sich auch ohne neue Liste ändern und werden jedes Mal verglichen.
 */
final class AppFiles {
    interface Net {
        byte[] get(String path) throws IOException;
    }

    static final String LIST = "files.txt";
    private static final String FREE = "frei";
    private static final int MAX_FILES = 3000;
    private static final long MAX_BYTES = 80_000_000L;
    private static final Pattern LINE = Pattern.compile("([0-9a-f]{64}|frei) ([A-Za-z0-9_-][A-Za-z0-9._-]*(?:/[A-Za-z0-9_-][A-Za-z0-9._-]*)*)");

    static final class Copy implements LanServer.Files {
        final String version;
        final String list;
        private final Map<String, String> sums;
        private final LanServer.Files source;

        Copy(String list, LanServer.Files source) throws IOException {
            this.list = list;
            this.source = source;
            String[] lines = list.split("\n");
            if (!lines[0].matches("v [0-9A-Za-z]{1,40}") || lines.length > MAX_FILES) throw new IOException("Dateiliste unlesbar");
            version = lines[0].substring(2);
            sums = new LinkedHashMap<>();
            for (int i = 1; i < lines.length; i++) {
                Matcher m = LINE.matcher(lines[i]);
                if (!m.matches()) throw new IOException("Dateiliste unlesbar");
                sums.put(m.group(2), m.group(1));
            }
            if (!sums.containsKey("index.html")) throw new IOException("Dateiliste unvollständig");
        }

        /** Woran man diese Kopie erkennt: die Liste und der Inhalt der freien Dateien. */
        String mark() throws IOException {
            StringBuilder s = new StringBuilder(list);
            for (Map.Entry<String, String> e : sums.entrySet()) if (e.getValue().equals(FREE)) s.append(sum(source.read(e.getKey())));
            return sum(s.toString().getBytes(StandardCharsets.UTF_8));
        }

        /** Nur, was in der Liste steht. */
        @Override
        public byte[] read(String path) throws IOException {
            return sums.containsKey(path) ? source.read(path) : null;
        }
    }

    private final File dir;
    private volatile Copy current;

    AppFiles(LanServer.Files bundled, File dir) throws IOException {
        this.dir = dir;
        byte[] list = bundled.read(LIST);
        if (list == null) throw new IOException("Mitgelieferte Seite fehlt");
        Copy own = new Copy(new String(list, StandardCharsets.UTF_8), bundled);
        current = own;
        String stamp = own.mark();
        // Neu installiert: Die mitgelieferte Seite ist neuer als eine früher geladene.
        if (stamp.equals(text(new File(dir, "bundle")))) {
            String name = text(new File(dir, "current"));
            if (name != null && name.matches("[0-9a-f]{64}")) {
                try {
                    current = folder(new File(dir, name));
                } catch (IOException e) {
                    current = own;
                }
            }
        } else {
            delete(dir);
            if (!dir.mkdirs() && !dir.isDirectory()) return; // kein Platz: Die mitgelieferte Seite geht immer
            write(new File(dir, "bundle"), stamp.getBytes(StandardCharsets.UTF_8));
        }
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) if (f.isDirectory() && !f.getName().equals(current.mark())) delete(f);
    }

    Copy current() {
        return current;
    }

    /** Holt die neueste Fassung. true: Es gab eine neue, sie gilt ab jetzt. */
    synchronized boolean update(Net net) throws IOException {
        byte[] raw = net.get(LIST);
        Copy was = current;
        Map<String, byte[]> free = new LinkedHashMap<>();
        Copy next = new Copy(new String(raw, StandardCharsets.UTF_8), free::get);
        for (Map.Entry<String, String> e : next.sums.entrySet()) if (e.getValue().equals(FREE)) free.put(e.getKey(), net.get(e.getKey()));
        String name = next.mark();
        if (name.equals(was.mark())) return false;
        File tmp = new File(dir, "neu");
        delete(tmp);
        long all = 0;
        for (Map.Entry<String, String> e : next.sums.entrySet()) {
            String path = e.getKey();
            byte[] data = free.get(path);
            boolean checked = data == null;
            if (checked && e.getValue().equals(was.sums.get(path))) data = was.read(path);
            if (data == null || (checked && !sum(data).equals(e.getValue()))) data = net.get(path);
            all += data.length;
            if (all > MAX_BYTES) throw new IOException("zu groß");
            // Mitten in einer Veröffentlichung können alte und neue Dateien gemischt kommen: dann beim nächsten Mal.
            if (checked && !sum(data).equals(e.getValue())) throw new IOException("Prüfsumme passt nicht: " + path);
            write(new File(tmp, path), data);
        }
        write(new File(tmp, LIST), raw);
        File to = new File(dir, name);
        delete(to);
        if (!tmp.renameTo(to)) throw new IOException("Umbenennen ging nicht");
        current = folder(to);
        write(new File(dir, "current"), name.getBytes(StandardCharsets.UTF_8));
        return true;
    }

    private static Copy folder(File d) throws IOException {
        String list = text(new File(d, LIST));
        if (list == null) throw new IOException("Kopie fehlt");
        return new Copy(list, p -> {
            File f = new File(d, p);
            return f.isFile() ? bytes(f) : null;
        });
    }

    static String sum(byte[] data) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) s.append(String.format(Locale.ROOT, "%02x", b));
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String text(File f) {
        try {
            return f.isFile() ? new String(bytes(f), StandardCharsets.UTF_8) : null;
        } catch (IOException e) {
            return null;
        }
    }

    private static byte[] bytes(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            return all(in, Integer.MAX_VALUE);
        }
    }

    static byte[] all(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) >= 0; ) {
            out.write(b, 0, n);
            if (out.size() > max) throw new IOException("zu groß");
        }
        return out.toByteArray();
    }

    private static void write(File f, byte[] data) throws IOException {
        File d = f.getParentFile();
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("Ordner ging nicht: " + d);
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(data);
        }
    }

    private static void delete(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) delete(x);
        f.delete();
    }
}
