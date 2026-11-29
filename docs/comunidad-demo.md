# Comunidad ficticia de dev

24 perfiles públicos navegables con una mascota y un emprendimiento cada uno. Una etiqueta Demo por perfil. No son identidades de Supabase Auth ni cuentas para iniciar sesión; no reciben mensajes, reservas, pagos o experiencia. Las cuentas reales mantienen sus flujos existentes.

Datos: `data/comunidad-demo.json`. Presentación y puerta por dominio: `js/comunidad-demo.js`. Desactivado en producción. Red → Descubrir contiene los perfiles; Servicios contiene 18 ofertas y Market 6 productos de comida.

Fotos sintéticas creadas con la herramienta integrada image_gen. No representan personas, negocios o mascotas reales. Archivos optimizados locales en `assets/demo/`. No se usaron API de pago ni claves externas.

Prompt de retratos: una fotografía cuadrada realista de una persona ficticia chilena con su mascota, ambos rostros visibles, patio arbolado, luz natural, sin texto ni marcas. Las variaciones de persona y animal están registradas en `comunidad-demo-imagenes.json`.

Prompt de productos: fotografía cuadrada de comercio electrónico, bolsa kraft y cuenco con bocaditos para mascotas, fondo crema, luz natural, sin texto ni marcas; ingrediente según el nombre del producto.

Para retirar el catálogo, quitar la carga de comunidad-demo.js del HTML; no es necesaria una limpieza de la base de datos compartida.

Las 24 mascotas tienen una publicación con foto en el feed local de Ladra; IDs y fechas son estables y no se regeneran al recargar. Se pueden seguir desde Descubrir, su perfil o el feed. Los seguimientos demo se guardan en localStorage, separados por cuenta (o visitante), y se muestran junto a los animales reales en Animales que sigo. No se envían sus IDs ficticios a las funciones sociales de Supabase. No se suman a las publicaciones propias, al ranking ni a la experiencia.
