import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.JWT_SECRET ??= "secreto-solo-para-pruebas";
const MONGO_URI = process.env.MONGO_TEST_URI ?? "mongodb://127.0.0.1:27017/biblioteca_test";

const { default: app } = await import("../src/app.js");
const { default: Usuario } = await import("../src/models/usuarioModel.js");
const { default: Libro } = await import("../src/models/librosModel.js");

let servidor;
let base;

const api = async (metodo, ruta, { token, body } = {}) => {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};

const registrar = async (nombre, extra = {}) => {
  const email = `${nombre}@prueba.co`;
  const registro = await api("POST", "/api/usuarios", {
    body: { nombre, email, password: "clave-123", ...extra },
  });
  return { email, registro, id: registro.data.usuario?.id };
};

const entrar = async (email) =>
  (await api("POST", "/api/usuarios/login", { body: { email, password: "clave-123" } })).data.token;

const crearAdmin = async () => {
  await Usuario.create({ nombre: "admin", email: "admin@prueba.co", password: "clave-123", rol: "admin" });
  return entrar("admin@prueba.co");
};

before(async () => {
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Usuario.init();
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once("listening", listo));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

beforeEach(async () => {
  for (const coleccion of Object.values(mongoose.connection.collections)) await coleccion.deleteMany({});
});

after(async () => {
  servidor?.close();
  await mongoose.disconnect();
});

test("el registro no permite asignarse el rol de admin ni expone la contraseña", async () => {
  const { registro } = await registrar("ana", { rol: "admin", permisos: { modificar_usuarios: true } });
  assert.equal(registro.status, 201);
  assert.equal(registro.data.usuario.rol, "usuario");
  assert.ok(!JSON.stringify(registro.data).includes("$2"));
  const guardado = await Usuario.findOne({ email: "ana@prueba.co" });
  assert.equal(guardado.permisos.modificar_usuarios, false);
});

test("rechaza correos repetidos y datos incompletos", async () => {
  await registrar("ana");
  assert.equal((await registrar("ana")).registro.status, 409);
  assert.equal((await api("POST", "/api/usuarios", { body: { nombre: "x" } })).status, 400);
});

test("el login valida credenciales y no acepta operadores de MongoDB", async () => {
  const { email } = await registrar("ana");
  assert.ok(await entrar(email));
  const mala = await api("POST", "/api/usuarios/login", { body: { email, password: "otra" } });
  assert.equal(mala.status, 401);
  const inyeccion = await api("POST", "/api/usuarios/login", { body: { email: { $ne: null }, password: "clave-123" } });
  assert.equal(inyeccion.status, 400);
});

test("un usuario no puede cambiar su propio rol", async () => {
  const { email, id } = await registrar("ana");
  const token = await entrar(email);
  const res = await api("PUT", `/api/usuarios/${id}`, { token, body: { nombre: "Ana María", rol: "admin" } });
  assert.equal(res.status, 200);
  assert.equal(res.data.usuario.nombre, "Ana María");
  assert.equal(res.data.usuario.rol, "usuario");
});

test("un usuario inhabilitado pierde el acceso", async () => {
  const { email, id } = await registrar("ana");
  const token = await entrar(email);
  assert.equal((await api("DELETE", `/api/usuarios/${id}`, { token })).status, 200);
  assert.equal((await api("GET", "/api/usuarios/perfil", { token })).status, 401);
  assert.equal(await entrar(email), undefined);
});

test("solo un admin crea libros y los eliminados dejan de ser visibles", async () => {
  const { email } = await registrar("ana");
  const usuario = await entrar(email);
  const admin = await crearAdmin();
  const body = { titulo: "Cien años de soledad", autor: "Gabriel García Márquez" };
  assert.equal((await api("POST", "/api/libros", { token: usuario, body })).status, 403);
  const creado = await api("POST", "/api/libros", { token: admin, body });
  assert.equal(creado.status, 201);
  const id = creado.data.libro._id;
  assert.equal((await api("GET", "/api/libros?titulo=soledad")).data.totalLibros, 1);
  assert.equal((await api("GET", "/api/libros?titulo=(")).status, 200);
  assert.equal((await api("DELETE", `/api/libros/${id}`, { token: admin })).status, 200);
  assert.equal((await api("GET", `/api/libros/${id}`)).status, 404);
  assert.equal((await api("GET", "/api/libros")).data.totalLibros, 0);
});

test("dos reservas simultáneas del mismo libro: solo una se acepta", async () => {
  const libro = await Libro.create({ titulo: "La hojarasca", autor: "Gabriel García Márquez" });
  const tokens = [];
  for (const nombre of ["ana", "luis"]) tokens.push(await entrar((await registrar(nombre)).email));
  const respuestas = await Promise.all(
    tokens.map((token) => api("POST", "/api/reservas", { token, body: { libroId: libro._id } }))
  );
  assert.deepEqual(respuestas.map((r) => r.status).sort(), [201, 400]);
});

test("reservar, devolver y consultar los historiales", async () => {
  const libro = await Libro.create({ titulo: "La hojarasca", autor: "Gabriel García Márquez" });
  const ana = await registrar("ana");
  const token = await entrar(ana.email);
  const otro = await entrar((await registrar("luis")).email);
  const reserva = await api("POST", "/api/reservas", { token, body: { libroId: libro._id } });
  const idReserva = reserva.data.reserva._id;
  assert.equal((await api("PUT", `/api/reservas/devolver/${idReserva}`, { token: otro })).status, 403);
  assert.equal((await api("PUT", `/api/reservas/devolver/${idReserva}`, { token })).status, 200);
  assert.equal((await Libro.findById(libro._id)).disponible, true);
  const delUsuario = await api("GET", `/api/usuarios/${ana.id}/historial`, { token });
  assert.equal(delUsuario.status, 200);
  assert.ok(delUsuario.data.historial[0].fechaEntrega);
  assert.equal((await api("GET", `/api/usuarios/${ana.id}/historial`, { token: otro })).status, 403);
  assert.equal((await api("GET", `/api/libros/${libro._id}/historial`, { token })).data.historial.length, 1);
});
