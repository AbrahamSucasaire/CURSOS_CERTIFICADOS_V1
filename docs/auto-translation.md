docker run -d --name libretranslate `
# Plan actual de idiomas

Por ahora el proyecto mantiene **todos los datos** (cursos, categorías, secciones, certificados, etc.) únicamente en español.

El selector de idioma (es/en) habilita o deshabilita traducciones **solo en la interfaz de usuario** utilizando el contexto `useLanguage`. Es decir, los textos fijos de la aplicación (botones, menús, etiquetas, mensajes) cambian de idioma, mientras que el contenido dinámico proveniente de la base de datos se sigue mostrando en español.

## ¿Por qué este enfoque?

- Prioriza la estabilidad funcional mientras la plataforma termina de consolidar su base de datos en español.
- Evita dependencias con servicios externos de traducción y reduce el mantenimiento.
- Permite avanzar rápidamente con otras funcionalidades críticas.

## Próximos pasos sugeridos

1. **Definir alcance de traducción automática/manual.** Cuando se decida traducir cursos, elegir si se hará con herramientas automáticas (ej. LibreTranslate) o mediante contenido editado a mano.
2. **Diseñar almacenamiento bilingüe.** Evaluar si se guardarán textos traducidos en columnas adicionales, tablas separadas o mediante un caché.
3. **Actualizar la API.** Extender las rutas para aceptar un parámetro `lang` cuando tenga sentido devolver contenido traducido.
4. **Documentar el flujo.** Una vez habilitadas las traducciones dinámicas, actualizar este documento con la arquitectura definitiva.

Hasta entonces, basta con mantener el contexto `useLanguage` y revisar las vistas para que usen `t("clave")` en los textos visibles de la interfaz.
