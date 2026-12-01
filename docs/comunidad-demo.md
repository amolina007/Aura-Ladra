# Comunidad ficticia de dev

24 perfiles públicos navegables con una mascota y un emprendimiento cada uno. Una etiqueta Demo por perfil. No son identidades de Supabase Auth ni cuentas para iniciar sesión; no reciben mensajes, reservas, pagos o experiencia. Las cuentas reales mantienen sus flujos existentes.

Datos: `data/comunidad-demo.json`. Presentación y puerta por dominio: `js/comunidad-demo.js`. Desactivado en producción. Red → Descubrir contiene los perfiles; Servicios contiene 18 ofertas y Market 6 productos de comida.

Fotos sintéticas creadas con la herramienta integrada image_gen. No representan personas, negocios o mascotas reales. Archivos optimizados locales en `assets/demo/`. No se usaron API de pago ni claves externas.

Prompt de retratos: una fotografía cuadrada realista de una persona ficticia chilena con su mascota, ambos rostros visibles, patio arbolado, luz natural, sin texto ni marcas. Las variaciones de persona y animal están registradas en `comunidad-demo-imagenes.json`.

Prompt de productos: fotografía cuadrada de comercio electrónico, bolsa kraft y cuenco con bocaditos para mascotas, fondo crema, luz natural, sin texto ni marcas; ingrediente según el nombre del producto.

Para retirar el catálogo, quitar la carga de comunidad-demo.js del HTML; no es necesaria una limpieza de la base de datos compartida.

Las 24 mascotas tienen una publicación con foto en el feed local de Ladra; IDs y fechas son estables y no se regeneran al recargar. Se pueden seguir desde Descubrir, su perfil o el feed. Los seguimientos demo se guardan en localStorage, separados por cuenta (o visitante), y se muestran junto a los animales reales en Animales que sigo. No se envían sus IDs ficticios a las funciones sociales de Supabase. No se suman a las publicaciones propias, al ranking ni a la experiencia.

## Fotos de ofertas · diciembre de 2026

Las 24 ofertas tienen `oferta_foto` y `oferta_foto_alt`, separados del retrato de la persona y de las publicaciones personales. Los 18 servicios usan 10 nuevas fotografías sintéticas: baño, cepillado, schnauzer, deslanado, consulta general, consulta felina, nutrición, veterinaria a domicilio, paseos y cuidado en casa. Los seis alimentos conservan sus fotos de producto. Se reutilizan fotografías cuando ilustran el mismo tipo de atención.

La vitrina y el bloque del negocio en el perfil muestran la foto de la oferta; los perfiles y el feed mantienen sus retratos y momentos propios. Se conserva una etiqueta Demo por perfil. Las modalidades de visita y consulta en casa son `domicilio`; los paseos, `aire_libre`. No se crean reservas ni se cambian permisos o cuentas.

Activos: `assets/demo/servicio-*.webp`. Herramienta integrada: `image_gen`, sin CLI ni nuevas claves. Prompts exactos, imágenes originales, hashes y perfiles asociados: `comunidad-demo-servicios-imagenes.json`. Se optimizó únicamente tamaño y formato a WebP; no se editaron los rasgos de animales reales. Las escenas son ficticias. Revisión visual de las diez nuevas escenas y los seis productos existentes.
