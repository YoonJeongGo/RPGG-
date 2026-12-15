package kr.harbor.lasttrain;

import java.io.IOException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Bounded UTF-16 input from a strict UTF-8 decoder. No comments, duplicate keys, or JS literals. */
final class Json {
    private static final Pattern NUMBER = Pattern.compile("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?");
    private final String input;
    private int i;
    private int budget;

    private Json(String input, int budget) {
        this.input = input;
        this.budget = budget;
    }

    static Object read(String text, int nodes) throws IOException {
        Json j = new Json(text, nodes);
        Object v = j.value(0);
        j.space();
        if (j.i != text.length()) throw j.error();
        return v;
    }

    private IOException error() { return new IOException("JSON 형식이나 크기를 확인해 주세요."); }

    private void space() {
        while (i < input.length() && " \t\r\n".indexOf(input.charAt(i)) >= 0) i++;
    }

    private boolean take(char c) {
        if (i == input.length() || input.charAt(i) != c) return false;
        i++;
        return true;
    }

    private Object value(int depth) throws IOException {
        space();
        if (--budget < 0 || depth > 24 || i == input.length()) throw error();
        if (take('{')) {
            Map<String,Object> map = new LinkedHashMap<>();
            space();
            if (take('}')) return map;
            do {
                space();
                String key = string();
                space();
                if (!take(':') || map.containsKey(key)) throw error();
                map.put(key, value(depth+1));
                space();
            } while (take(','));
            if (!take('}')) throw error();
            return map;
        }
        if (take('[')) {
            List<Object> list = new ArrayList<>();
            space();
            if (take(']')) return list;
            do {
                list.add(value(depth+1));
                space();
            } while (take(','));
            if (!take(']')) throw error();
            return list;
        }
        if (input.charAt(i) == '"') return string();
        if (input.startsWith("true",i)) { i+=4; return true; }
        if (input.startsWith("false",i)) { i+=5; return false; }
        if (input.startsWith("null",i)) { i+=4; return null; }
        Matcher m = NUMBER.matcher(input).region(i, input.length());
        if (!m.lookingAt() || m.end()-i > 48) throw error();
        i = m.end();
        try {
            double n = Double.parseDouble(m.group());
            if (!Double.isFinite(n)) throw error();
            if ((long)n == n) return (long)n;
            return n;
        } catch (NumberFormatException bad) { throw error(); }
    }

    private String string() throws IOException {
        if (!take('"')) throw error();
        StringBuilder s = new StringBuilder();
        while (i < input.length()) {
            char c = input.charAt(i++);
            if (c == '"') {
                for (int k=0; k<s.length(); k++) {
                    if (Character.isSurrogate(s.charAt(k))) {
                        if (k+1 == s.length() || !Character.isSurrogatePair(s.charAt(k),s.charAt(k+1))) throw error();
                        k++;
                    }
                }
                return s.toString();
            }
            if (c < ' ') throw error();
            if (c == '\\') {
                if (i == input.length()) throw error();
                char e = input.charAt(i++);
                if (e == 'u') {
                    int code = 0;
                    for (int k=0; k<4; k++) {
                        if (i == input.length()) throw error();
                        char digit = input.charAt(i++);
                        int d = Character.digit(digit,16);
                        if (digit>127 || d<0) throw error();
                        code = code*16+d;
                    }
                    c = (char) code;
                } else {
                    int index = "\"\\/bfnrt".indexOf(e);
                    if (index<0) throw error();
                    c = "\"\\/\b\f\n\r\t".charAt(index);
                }
            }
            s.append(c);
        }
        throw error();
    }

    static String write(Object o) {
        StringBuilder out = new StringBuilder();
        append(out, o);
        return out.toString();
    }

    private static void append(StringBuilder out, Object value) {
        if (value instanceof String) {
            String s = (String)value;
            out.append('"');
            for (int p=0;p<s.length();p++) {
                char c = s.charAt(p);
                if (c == '"' || c == '\\') out.append('\\').append(c);
                else if (c < ' ' || c == '<' || c == '>' || c == '&' || c == 0x2028 || c == 0x2029) {
                    out.append("\\u");
                    for (int shift=12; shift>=0; shift-=4) out.append(Character.forDigit((c>>shift)&15,16));
                } else out.append(c);
            }
            out.append('"');
        } else if (value instanceof Map) {
            out.append('{');
            boolean first = true;
            for (Map.Entry<?,?> e : ((Map<?,?>)value).entrySet()) {
                if (!first) out.append(',');
                append(out,e.getKey());
                out.append(':');
                append(out,e.getValue());
                first = false;
            }
            out.append('}');
        } else if (value instanceof List) {
            out.append('[');
            boolean first = true;
            for (Object v : (List<?>)value) {
                if (!first) out.append(',');
                append(out,v);
                first = false;
            }
            out.append(']');
        } else out.append(value);
    }
}
