package kr.harbor.lasttrain;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Pattern;

final class Episode {
    interface Picture {
        void check(String path, int width, int height) throws IOException;
    }

    private static final Pattern KEY = Pattern.compile("[a-zA-Z0-9_-]{1,80}");
    private static final Pattern PERSON = Pattern.compile("[a-fA-F0-9]{12}");
    private static final Pattern PART = Pattern.compile("[\\p{L}\\p{M}0-9_-][\\p{L}\\p{M}0-9_ .()-]{0,95}");
    private static final Pattern UNSAFE = Pattern.compile("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f\\u202a-\\u202e\\u2066-\\u2069]");

    final String id, title, json;
    final Set<String> paths = new HashSet<>();

    static boolean key(String s) {
        return KEY.matcher(s).matches() && !Arrays.asList("__proto__","__defineGetter__","__defineSetter__",
            "__lookupGetter__","__lookupSetter__","constructor","prototype","toString",
            "valueOf","hasOwnProperty","propertyIsEnumerable","isPrototypeOf","toLocaleString").contains(s);
    }

    // Every component must survive a URI round trip without a second decode.
    static boolean path(String s) {
        if (s.isEmpty() || s.length()>240) return false;
        String[] parts=s.split("/",-1);
        if (parts.length>12) return false;
        for (String p: parts) {
            if (!PART.matcher(p).matches() || p.endsWith(".") || p.endsWith(" ")) return false;
        }
        return true;
    }

    static boolean picture(String name) {
        String n=name.toLowerCase(Locale.ROOT);
        return path(name) && (n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png") || n.endsWith(".webp"));
    }

    private static void require(boolean ok, String item) throws IOException {
        if (!ok) throw new IOException("회차 정보가 올바르지 않습니다 ("+item+").");
    }

    @SuppressWarnings("unchecked")
    private static Map<String,Object> fields(Object obj, String allowed) throws IOException {
        require(obj instanceof Map, "객체");
        Map<String,Object> result=(Map<String,Object>)obj;
        result.keySet().retainAll(Arrays.asList(allowed.split(" ")));
        return result;
    }

    private static List<?> array(Object v, int max, String name) throws IOException {
        require(v instanceof List && ((List<?>)v).size()<=max, name);
        return (List<?>)v;
    }

    private static String text(Map<String,Object> obj, String k, int limit, boolean empty) throws IOException {
        Object val=obj.get(k);
        require(val instanceof String, k);
        String s=(String)val;
        require(s.length()<=limit && !UNSAFE.matcher(s).find() && (empty || s.matches("(?s).*[^\\s\\p{Z}\\p{Cf}].*")), k);
        return s;
    }

    private static double number(Object val, double min, double max, String k) throws IOException {
        require(val instanceof Number, k);
        double n=((Number)val).doubleValue();
        require(n>=min && n<=max, k);
        return n;
    }

    private static int integer(Object val, int min, int max, String k) throws IOException {
        double n=number(val,min,max,k);
        require((int)n==n, k);
        return (int)n;
    }

    static void dimensions(int w, int h) throws IOException {
        require(w>0 && h>0 && w<=65535 && h<=65535 && (long)w*h<=48_000_000L, "이미지 해상도");
    }

    static void crop(Object v,int w,int h) throws IOException {
        List<?> box=array(v,4,"crop");
        require(box.size()==4, "crop");
        int x=integer(box.get(0),0,w-1,"crop.x");
        int y=integer(box.get(1),0,h-1,"crop.y");
        integer(box.get(2),1,w-x,"crop.width");
        integer(box.get(3),1,h-y,"crop.height");
    }

    private static void person(Object v, Set<String> people) throws IOException {
        require(v instanceof String && PERSON.matcher((String)v).matches() && people.contains(v), "인물 ID");
    }

    private static void cast(Object value, Set<String> people) throws IOException {
        Set<Object> seen=new HashSet<>();
        for (Object v: array(value,512,"cast")) {
            person(v,people);
            require(seen.add(v),"중복 인물");
        }
    }

    static void line(Object value, Set<String> people) throws IOException {
        Map<String,Object> l=fields(value,"text type speaker x y align size");
        text(l,"text",4096,false);
        require(Arrays.asList("speech","caption","sfx","thought").contains(l.get("type")),"type");
        if (!"".equals(l.get("speaker"))) person(l.get("speaker"),people);
        require(Arrays.asList("left","center","right").contains(l.get("align")),"align");
        number(l.get("x"),0,100,"x");
        number(l.get("y"),-10000,10000,"y");
        if (l.containsKey("size")) number(l.get("size"),0.01,16,"size");
    }

    private void image(Map<String,Object> obj, String field, String prefix, Picture file, int w, int h) throws IOException {
        String name=text(obj,field,240,false);
        require(picture(name),field);
        file.check(name,w,h);
        paths.add(name);
        obj.put(field,prefix+name);
    }

    Episode(String raw, String revision, Set<String> people, Picture file) throws IOException {
        Map<String,Object> ep=fields(Json.read(raw,100000),"id no title hero cast summary date thumb region panels");
        id=text(ep,"id",80,false);
        require(key(id),"id");
        integer(ep.get("no"),1,9999999,"no");
        title=text(ep,"title",240,false);
        text(ep,"summary",8192,false);
        text(ep,"region",256,false);
        String date=text(ep,"date",10,false);
        try { require(date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") && LocalDate.parse(date).getYear()>0, "date"); }
        catch (DateTimeParseException bad) { throw new IOException("회차 날짜를 확인해 주세요."); }
        person(ep.get("hero"), people);
        cast(ep.get("cast"), people);
        String prefix="pkg/"+id+"/"+revision+"/";
        image(ep,"thumb",prefix,file,0,0);
        List<?> panels=array(ep.get("panels"),1000,"panels");
        require(!panels.isEmpty(),"컷 없음");
        Set<String> panelIds=new HashSet<>();
        for (Object value:panels) {
            Map<String,Object> p=fields(value,"id src w h crop cast location technique lines gap");
            String pid=text(p,"id",80,false);
            require(key(pid) && panelIds.add(pid),"컷 ID");
            int w=integer(p.get("w"),1,65535,"w"), h=integer(p.get("h"),1,65535,"h");
            dimensions(w,h);
            if (p.containsKey("crop")) crop(p.get("crop"),w,h);
            cast(p.get("cast"),people);
            text(p,"location",512,false);
            text(p,"technique",512,true);
            number(p.get("gap"),0,10000,"gap");
            for (Object l: array(p.get("lines"),256,"lines")) line(l,people);
            image(p,"src",prefix,file,w,h);
        }
        json=Json.write(ep);
    }
}
