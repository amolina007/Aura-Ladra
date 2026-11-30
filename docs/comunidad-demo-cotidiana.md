# Fotos y publicaciones cotidianas demo

24 fotografías nuevas generadas con image_gen integrada a partir de los 24 retratos ficticios existentes. Se conserva la apariencia de cada persona y mascota como referencia; escenas de casa, juegos y paseos, luz cotidiana, encuadres informales y filtros suaves en parte de la colección. Prompts y hashes: comunidad-demo-cotidiana-imagenes.json. Activos: assets/demo/cotidiana-01.webp a cotidiana-24.webp.

Cada perfil tiene dos publicaciones con dos fotografías diferentes (48 en total). Fechas y horas pseudoaleatorias fijadas, entre 18 de septiembre y 29 de noviembre de 2026, dentro del período comprobable del repositorio Convergencia Aura (primer commit 44e4b2c, 17 de septiembre). Son fechas ilustrativas del catálogo demo, no antigüedad real de cuentas ni de actividad. No cambian al recargar. Se conserva el ID de la publicación original; las nuevas usan sufijo 02. El campo publicacion sigue disponible para lectores anteriores; publicaciones contiene el historial completo.

Ladra muestra el historial en el perfil y feed; Core lo incorpora en el perfil público y feed al comprobar la identidad y permisos existentes. No cambia permisos, base compartida, cuentas ni interacciones. Producción queda excluida por las puertas actuales. El botón Core de Ladra usa la apariencia del control de Ritmos, verde con borde, radio de 12px y altura de 44px junto a la campana.

Verificación: 6 pruebas de Ladra, 28 de lectores/adaptadores Core y 179 Aura Coin aprobadas; build Webpack correcto. DB general falla por fixture OSS previo; lint global conserva 182 errores previos. Revisión visual de las 24 imágenes.
