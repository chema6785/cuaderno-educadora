package es.cuadernoeducadora.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/* Widget «Lo que toca»: lo que hay ahora y lo siguiente del horario, medicación, parte y citas.
   Los datos los deja la app (WidgetPlugin) para los próximos días: horas y textos del horario,
   nunca nombres de niños ni de medicamentos. Se repinta solo en cada cambio con una alarma no urgente. */
public class WidgetHorario extends AppWidgetProvider {
    static final String PREFS = "cuaderno_widget";
    static final String TIC = "es.cuadernoeducadora.app.WIDGET_TIC";

    public static void actualizarTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetHorario.class));
        if (ids != null && ids.length > 0) pintar(c, m, ids);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { pintar(c, m, ids); }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (TIC.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) actualizarTodos(c);
    }

    @Override
    public void onDisabled(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(tic(c));
    }

    static PendingIntent tic(Context c) {
        Intent i = new Intent(c, WidgetHorario.class).setAction(TIC);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static long medianoche(long t) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(t);
        k.set(Calendar.HOUR_OF_DAY, 0); k.set(Calendar.MINUTE, 0); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        return k.getTimeInMillis();
    }

    static String cuando(long t, long ahora) {
        String h = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(t));
        long dias = Math.round((medianoche(t) - medianoche(ahora)) / 86400000.0);
        if (dias == 0) return h;
        if (dias == 1) return "mañana " + h;
        return new SimpleDateFormat("EEE", new Locale("es", "ES")).format(new Date(t)) + " " + h;
    }

    static void pintar(Context c, AppWidgetManager m, int[] ids) {
        long ahora = System.currentTimeMillis();
        long proximo = ahora + 60 * 60000L;
        String cab = "Lo que toca", lineaAhora, lista = "", k = "";
        try {
            String txt = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("datos", null);
            if (txt == null || txt.isEmpty()) throw new Exception("sin datos");
            JSONObject d = new JSONObject(txt);
            JSONArray ev = d.optJSONArray("ev");
            JSONArray fuera = d.optJSONArray("fuera");
            if (d.optLong("hasta", 0) < ahora) throw new Exception("viejo");
            boolean esFuera = false;
            if (fuera != null) for (int i = 0; i < fuera.length(); i++) {
                JSONObject s = fuera.getJSONObject(i);
                long a = s.getLong("a"), b = s.getLong("b");
                if (a <= ahora && ahora < b) { esFuera = true; proximo = Math.min(proximo, b); }
                else if (a > ahora) proximo = Math.min(proximo, a);
            }
            String actual = null;
            List<String> sig = new ArrayList<>();
            if (ev != null) for (int i = 0; i < ev.length(); i++) {
                JSONObject e = ev.getJSONObject(i);
                long t = e.getLong("t"), f = e.optLong("f", 0);
                String linea = e.optString("i", "•") + " " + e.optString("x", "");
                if (t <= ahora && f > ahora) {
                    if (actual == null) { actual = linea; k = e.optString("k", ""); proximo = Math.min(proximo, f); }
                } else if (t > ahora) {
                    if (sig.size() < 4) { sig.add(cuando(t, ahora) + "  " + linea); if (sig.size() == 1 && actual == null) k = e.optString("k", ""); }
                    proximo = Math.min(proximo, t);
                }
            }
            if (esFuera) { cab = "Fuera de turno"; lineaAhora = sig.isEmpty() ? "Sin nada apuntado" : "Próximo en tu turno:"; k = ""; }
            else lineaAhora = actual != null ? "Ahora: " + actual : "Ahora: nada del horario";
            StringBuilder sb = new StringBuilder();
            for (String s : sig) { if (sb.length() > 0) sb.append('\n'); sb.append(s); }
            lista = sb.length() > 0 ? sb.toString() : "No hay nada más en los próximos días.";
        } catch (Exception e) {
            lineaAhora = "Abre el cuaderno";
            lista = "Al abrirlo se pone al día lo que toca.";
            k = "";
        }
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_horario);
        v.setTextViewText(R.id.w_cab, cab);
        v.setTextViewText(R.id.w_ahora, lineaAhora);
        v.setTextViewText(R.id.w_lista, lista);
        Intent abrir = new Intent(Intent.ACTION_VIEW, Uri.parse("cuadernoedu://aviso/" + k), c, MainActivity.class);
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_raiz, PendingIntent.getActivity(c, 1, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        for (int id : ids) m.updateAppWidget(id, v);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.set(AlarmManager.RTC, proximo + 2000, tic(c));
    }
}
