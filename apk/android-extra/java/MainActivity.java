package es.cuadernoeducadora.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin propio: la app le pasa al widget lo que toca (sin nombres de niños ni medicamentos)
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
