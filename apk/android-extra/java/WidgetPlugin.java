package es.cuadernoeducadora.app;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void guardar(PluginCall call) {
        String datos = call.getString("datos", "");
        Context c = getContext();
        c.getSharedPreferences(WidgetHorario.PREFS, Context.MODE_PRIVATE).edit().putString("datos", datos).apply();
        WidgetHorario.actualizarTodos(c);
        call.resolve();
    }
}
