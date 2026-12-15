# Biblioteca Digital · API REST

API para administrar usuarios, libros y reservas de una biblioteca, con autenticación JWT, control de acceso y pruebas de integración.

[![ci](https://github.com/cfvizcaino/proyecto2-Backend/actions/workflows/ci.yml/badge.svg)](https://github.com/cfvizcaino/proyecto2-Backend/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)

## Qué hace

- **Cuentas:** registro, inicio de sesión con JWT y contraseñas cifradas con bcrypt.
- **Permisos:** el rol se asigna por fuera del registro, y solo un administrador puede cambiarlo.
- **Catálogo:** búsqueda por título, autor, género, editorial, año y disponibilidad, con paginación.
- **Reservas sin choques:** si dos personas piden el mismo libro a la vez, solo una lo obtiene.
- **Borrado lógico:** usuarios y libros se inhabilitan sin perder su historial.

## Ejecutar

Necesitas Node.js 20.19 o superior y MongoDB.

```bash
git clone https://github.com/cfvizcaino/proyecto2-Backend.git
cd proyecto2-Backend/biblioteca-backend
npm ci
cp .env.example .env   # cambia JWT_SECRET por un valor propio
npm run dev
```

El API queda en <http://localhost:3030>.

### Crear el primer administrador

Registra una cuenta y cámbiale el rol desde `mongosh`:

```js
use biblioteca
db.usuarios.updateOne({ email: "tu@correo.com" }, { $set: { rol: "admin" } })
```

## Pruebas

```bash
npm test
```

Usan una base aparte, `biblioteca_test`, que **se vacía en cada prueba**. Para apuntar a otra, define `MONGO_TEST_URI`.

Cubren registro, inicio de sesión, permisos, borrado lógico, historiales y reservas simultáneas.

## Endpoints

Los protegidos necesitan el encabezado `Authorization: Bearer <token>`.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/api/usuarios` | Público | Registrarse |
| POST | `/api/usuarios/login` | Público | Obtener el token |
| GET | `/api/usuarios/perfil` | Usuario | Ver el perfil propio |
| PUT | `/api/usuarios/:id` | Dueño o admin | Actualizar la cuenta |
| DELETE | `/api/usuarios/:id` | Dueño o admin | Inhabilitar la cuenta |
| GET | `/api/usuarios/:id/historial` | Dueño, admin o permiso `modificar_usuarios` | Reservas del usuario |
| GET | `/api/libros` | Público | Buscar libros |
| GET | `/api/libros/:id` | Público | Ver un libro |
| POST | `/api/libros` | Admin | Crear un libro |
| PUT | `/api/libros/:id` | Admin | Actualizar un libro |
| DELETE | `/api/libros/:id` | Admin | Inhabilitar un libro |
| GET | `/api/libros/:id/historial` | Usuario | Reservas del libro |
| POST | `/api/reservas` | Usuario | Reservar por 3 días |
| PUT | `/api/reservas/devolver/:id` | Dueño o admin | Devolver el libro |
| GET | `/api/reservas/mis-reservas` | Usuario | Ver las reservas propias |
| GET | `/api/reservas` | Admin | Ver todas las reservas |

Ejemplo de búsqueda: `GET /api/libros?autor=Gabriel%20García%20Márquez&disponible=true&page=1&limit=10`

## Estructura

```text
biblioteca-backend/
├── server.js          # Conexión y arranque
├── src/
│   ├── routes/        # Rutas
│   ├── controllers/   # Lógica de cada recurso
│   ├── middleware/    # Autenticación
│   └── models/        # Esquemas de Mongoose
└── tests/             # Pruebas de integración
```

Proyecto académico de Cristian Vizcaíno, Universidad del Norte (2025).
