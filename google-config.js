// Identificadores de la app en Google Cloud (para subir/bajar la copia cifrada a Google Drive).
// No son secretos ni dan acceso a nada: identifican la app ante Google, y cada persona tiene
// que dar permiso con su propia cuenta. La app solo puede ver los archivos que ella misma crea.
// webClientId: cliente «Aplicación web» · desktopClientId/Secret: cliente «App de escritorio».
const GOOGLE_CFG = {
  webClientId: '956678859792-4jhikjllto6srhutkhpnv6urcjreq5nl.apps.googleusercontent.com',
  desktopClientId: '',
  desktopClientSecret: '',
};
if (typeof module !== 'undefined' && module.exports) module.exports = GOOGLE_CFG;
else self.GOOGLE_CFG = GOOGLE_CFG;
