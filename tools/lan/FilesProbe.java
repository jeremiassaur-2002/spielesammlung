package de.zauberstich.app;

import java.io.File;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/** Ein Start der App im Kleinen, zum Testen: FilesProbe <mitgelieferte Seite> <Speicher> <Adresse oder -> <Datei> */
final class FilesProbe {
    public static void main(String[] a) throws Exception {
        Path root = Paths.get(a[0]);
        AppFiles f = new AppFiles(p -> Files.isRegularFile(root.resolve(p)) ? Files.readAllBytes(root.resolve(p)) : null, new File(a[1]));
        show(f, a[3]);
        if (a[2].equals("-")) return;
        try {
            System.out.println(f.update(p -> {
                HttpURLConnection c = (HttpURLConnection) new URL(a[2] + p).openConnection();
                if (c.getResponseCode() != 200) throw new IOException(p + ": " + c.getResponseCode());
                return AppFiles.all(c.getInputStream(), 1000000);
            }));
        } catch (IOException e) {
            System.out.println("Fehler " + e.getMessage());
        }
        show(f, a[3]);
    }

    private static void show(AppFiles f, String path) throws IOException {
        byte[] b = f.current().read(path);
        System.out.println(f.current().version + " " + (b == null ? "-" : new String(b, StandardCharsets.UTF_8)));
    }
}
