package kr.harbor.lasttrain;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.util.JsonReader;
import android.util.JsonToken;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class DeviceFiles {
    // Skip bundled panels without materializing a second copy of the web catalog.
    static void catalog(AssetManager assets,Set<String> people,Set<String> bundled) throws IOException {
        try (JsonReader reader=new JsonReader(new BufferedReader(new InputStreamReader(
                assets.open("www/catalog.json",AssetManager.ACCESS_STREAMING),StandardCharsets.UTF_8),65536))) {
            reader.beginObject();
            while (reader.hasNext()) {
                String key=reader.nextName();
                Set<String> ids;
                if ("characters".equals(key)) ids=people;
                else if ("episodes".equals(key)) ids=bundled;
                else { reader.skipValue(); continue; }
                reader.beginArray();
                while (reader.hasNext()) {
                    reader.beginObject();
                    while (reader.hasNext()) {
                        if (reader.nextName().equals("id")) ids.add(reader.nextString());
                        else reader.skipValue();
                    }
                    reader.endObject();
                }
                reader.endArray();
            }
            reader.endObject();
        }
    }

    static int[] inspect(File file) throws IOException {
        String name=file.getName().toLowerCase(Locale.ROOT);
        String expected=name.endsWith(".png") ? "image/png" : name.endsWith(".webp") ? "image/webp" : "image/jpeg";
        int[] size=new int[2];
        // Decode just one reduced image at a time, including for tall, shared panel sheets.
        try {
            Bitmap b=ImageDecoder.decodeBitmap(ImageDecoder.createSource(file),(decoder,info,source)->{
                size[0]=info.getSize().getWidth();
                size[1]=info.getSize().getHeight();
                if (!expected.equals(info.getMimeType()) || info.isAnimated()) throw new IllegalArgumentException();
                try { Episode.dimensions(size[0],size[1]); }
                catch (IOException bad) { throw new IllegalArgumentException(bad); }
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                decoder.setOnPartialImageListener(error->false);
                decoder.setTargetSampleSize(Math.max(1,(Math.max(size[0],size[1])+511)/512));
            });
            b.recycle();
        } catch (IOException | RuntimeException bad) {
            throw new IOException("그림 형식, 해상도 또는 손상 여부를 확인해 주세요.");
        }
        return size;
    }

    // Validate the export envelope without making a second DOM of the user's notes.
    static boolean review(String json) throws IOException {
        try (JsonReader r=new JsonReader(new StringReader(json))) {
            Set<String> found=new HashSet<>();
            r.beginObject();
            while (r.hasNext()) {
                String key=r.nextName();
                if (!found.add(key)) return false;
                switch (key) {
                    case "format":
                        if (!"rpg-review-v1".equals(r.nextString())) return false;
                        continue;
                    case "reviews": case "bookmarks": case "favorites":
                        if (r.peek()!=JsonToken.BEGIN_ARRAY) return false;
                        break;
                    case "progress":
                        if (r.peek()!=JsonToken.BEGIN_OBJECT) return false;
                        break;
                    case "exportedAt":
                        if (r.peek()!=JsonToken.STRING && r.peek()!=JsonToken.NUMBER) return false;
                        break;
                    default: return false;
                }
                r.skipValue();
            }
            r.endObject();
            return found.size()==6 && r.peek()==JsonToken.END_DOCUMENT;
        }
    }
}
