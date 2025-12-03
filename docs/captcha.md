# Captcha visual interno

El portal de administración ahora utiliza un captcha propio basado en un código alfanumérico renderizado como imagen SVG. No requiere servicios externos ni cuotas de uso.

## Variable de entorno

Solo necesitas definir una clave secreta utilizada para firmar y validar los retos:

```
CAPTCHA_SECRET=una_clave_secreta_larga_y_unica
```

Colócala en tu archivo `.env.local` (o en el que se use para el entorno activo) y reinicia el servidor de desarrollo tras cambiarla.

## ¿Cómo funciona?

1. Al abrir el modal de login se solicita `GET /api/auth/captcha`, que genera un código aleatorio, lo firma con `CAPTCHA_SECRET` y devuelve la imagen y un token seguro.
2. El usuario escribe el código tal como aparece en la imagen. El formulario envía el valor junto al token mediante `POST /api/auth/login`.
3. La API de login valida el token y el código usando `CAPTCHA_SECRET`. Si algo no coincide (código errado, token alterado o reto vencido) la autenticación se bloquea.

El código expira cinco minutos después de emitirse; cada intento (fallido o exitoso) genera automáticamente un nuevo reto.
