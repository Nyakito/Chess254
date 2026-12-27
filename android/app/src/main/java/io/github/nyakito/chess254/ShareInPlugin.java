package io.github.nyakito.chess254;

import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Games shared to the app from another app (a PGN as text, or a .pgn file). A share can arrive
 * before the web page has loaded, so it is kept here until the page asks for it with take().
 * One that arrives while the app is open is also sent straight away as a "shared" event.
 */
@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
    /** The same limit as the paste screen's file picker. */
    private static final int MAX_BYTES = 5_000_000;
    private static String pending;
    private static ShareInPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject ret = new JSObject();
        synchronized (ShareInPlugin.class) {
            ret.put("text", pending);
            pending = null;
        }
        call.resolve(ret);
    }

    /** Called by MainActivity for the intent that started it and for later ones. */
    static void handle(ContentResolver resolver, Intent intent) {
        String text = read(resolver, intent);
        if (text == null || text.trim().isEmpty()) return;
        ShareInPlugin p = instance;
        if (p != null && p.hasListeners("shared")) {
            JSObject data = new JSObject();
            data.put("text", text);
            p.notifyListeners("shared", data);
        } else {
            synchronized (ShareInPlugin.class) {
                pending = text;
            }
        }
    }

    private static String read(ContentResolver resolver, Intent intent) {
        if (intent == null || intent.getAction() == null) return null;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action)) {
            CharSequence t = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (t != null) return t.toString();
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            return uri != null ? readUri(resolver, uri) : null;
        }
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            return readUri(resolver, intent.getData());
        }
        return null;
    }

    private static String readUri(ContentResolver resolver, Uri uri) {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_BYTES) return null;
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }
}
