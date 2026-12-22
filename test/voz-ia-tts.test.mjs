/**
 * tts-gemini.mjs sin llamar a la API: el pedido que se arma, la respuesta que se interpreta,
 * los reintentos, los errores sin la clave, y la línea de comandos contra un servidor local.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parecePasada, armarPedido,
  interpretarRespuesta,
  generarVoz,
  respuestaSimulada,
  sinClave,
  SinAudio,
} from "../.claude/skills/editar-reel-animado/scripts/voz/tts-gemini.mjs";
import { aPcm16, leerWav, traeBasura, wavConC2pa } from "../.claude/skills/editar-reel-animado/scripts/voz/_sonido.mjs";

const SCRIPT = fileURLToPath(new URL("../.claude/skills/editar-reel-animado/scripts/voz/tts-gemini.mjs", import.meta.url));
const CLAVE = "clave-de-mentira-123456";

const json = (cuerpo, estado = 200) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status: estado });

test("el pedido lleva la voz, el modo audio y la indicación antes del texto", () => {
  const p = armarPedido({ texto: " Hola a todos. ", direccion: "# AUDIO PROFILE: X\n#### TRANSCRIPT", voz: "Kore" });
  assert.deepEqual(p.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(p.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore");
  assert.equal(p.contents[0].parts[0].text, "# AUDIO PROFILE: X\n#### TRANSCRIPT\n\nHola a todos.");
});

test("sin dirección el texto va solo, y un texto vacío no se pide", () => {
  assert.equal(armarPedido({ texto: "Hola." }).contents[0].parts[0].text, "Hola.");
  assert.equal(armarPedido({ texto: "Hola." }).generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Puck");
  assert.throws(() => armarPedido({ texto: "  \n" }), /vacío/);
});

test("de la respuesta sale solo el sonido, con la frecuencia de la cabecera", () => {
  const r = interpretarRespuesta(respuestaSimulada("una frase de prueba para la voz", 24000));
  assert.equal(r.frecuencia, 24000);
  assert.equal(traeBasura(r.pcm), false);
  assert.ok(r.pcm.length / 2 / r.frecuencia > 1);
  assert.ok(r.uso.totalTokenCount > 0);
});

test("si llega PCM suelto, la frecuencia sale del mime (rate=)", () => {
  const pcm = aPcm16(new Float32Array(2400).fill(0.1));
  const resp = {
    candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=16000", data: pcm.toString("base64") } }] } }],
  };
  assert.equal(interpretarRespuesta(resp).frecuencia, 16000);
  resp.candidates[0].content.parts[0].inlineData.mimeType = "audio/L16";
  assert.equal(interpretarRespuesta(resp).frecuencia, 24000);
});

test("una respuesta sin audio es SinAudio, y un sonido con marcas se rechaza", () => {
  assert.throws(() => interpretarRespuesta({ candidates: [{ finishReason: "OTHER", content: { parts: [{ text: "hola" }] } }] }), SinAudio);
  const sucio = Buffer.concat([aPcm16(new Float32Array(200).fill(0.1)), Buffer.from("c2pa-dentro-del-sonido")]);
  const resp = { candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;rate=24000", data: sucio.toString("base64") } }] } }] };
  assert.throws(() => interpretarRespuesta(resp), /no la guardo/);
});

test("sinClave tapa la clave donde aparezca", () => {
  assert.equal(sinClave(`mala ${CLAVE} y otra ${CLAVE}`, CLAVE), "mala *** y otra ***");
});

test("reintenta si no viene audio y al final entrega la voz", async () => {
  let llamadas = 0;
  const fetchFn = async () => {
    llamadas += 1;
    return llamadas < 3 ? json({ candidates: [{ finishReason: "OTHER" }] }) : json(respuestaSimulada("hola de nuevo amigos"));
  };
  const r = await generarVoz({ texto: "hola de nuevo amigos", fetchFn, claveApi: CLAVE, espera: 0 });
  assert.equal(llamadas, 3);
  assert.equal(r.intentos, 3);
  assert.ok(r.pcm.length > 0);
});

test("a los 4 intentos sin audio da un error claro", async () => {
  let llamadas = 0;
  const fetchFn = async () => (llamadas++, json({ candidates: [{ finishReason: "OTHER" }] }));
  await assert.rejects(generarVoz({ texto: "hola", fetchFn, claveApi: CLAVE, espera: 0 }), /no devolvió audio después de 4 intentos/);
  assert.equal(llamadas, 4);
});

test("un rechazo de Google corta con el código y sin la clave, y manda la clave en el encabezado", async () => {
  let visto;
  const fetchFn = async (url, init) => {
    visto = { url, init };
    return json(`{"error":{"message":"API key ${CLAVE} not valid"}}`, 401);
  };
  await assert.rejects(
    generarVoz({ texto: "hola", fetchFn, claveApi: CLAVE, base: "https://ejemplo.test", modelo: "m-tts" }),
    (e) => {
      assert.match(e.message, /HTTP 401/);
      assert.ok(!e.message.includes(CLAVE), "el error no puede traer la clave");
      assert.ok(e.message.length < 400);
      return true;
    },
  );
  assert.ok(!visto.url.includes(CLAVE), "la clave no va en la URL");
  assert.equal(visto.init.headers["x-goog-api-key"], CLAVE);
  assert.equal(visto.url, "https://ejemplo.test/v1beta/models/m-tts:generateContent");
});

test("un 429 no se reintenta: se corta y se dice", async () => {
  let llamadas = 0;
  const fetchFn = async () => (llamadas++, json("{}", 429));
  await assert.rejects(generarVoz({ texto: "hola", fetchFn, claveApi: CLAVE, espera: 0 }), /HTTP 429/);
  assert.equal(llamadas, 1);
});

test("la línea de comandos contra un servidor local escribe un WAV limpio", async () => {
  const pedidos = [];
  const servidor = createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (c) => (cuerpo += c));
    req.on("end", () => {
      pedidos.push({ url: req.url, clave: req.headers["x-goog-api-key"], cuerpo: JSON.parse(cuerpo) });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(respuestaSimulada("una dos tres cuatro cinco seis")));
    });
  });
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  try {
    const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-tts-"));
    writeFileSync(join(carpeta, "guion.txt"), "Una dos tres. Cuatro cinco seis.\n");
    writeFileSync(join(carpeta, "perfil.txt"), "# AUDIO PROFILE: Prueba\n#### TRANSCRIPT\n");
    const salida = join(carpeta, "nueva", "voz.wav");
    const env = { ...process.env, GEMINI_API_KEY: CLAVE, GEMINI_BASE_URL: `http://127.0.0.1:${servidor.address().port}` };
    const r = await new Promise((cumplir) =>
      execFile(
        process.execPath,
        [SCRIPT, "--texto", join(carpeta, "guion.txt"), "--salida", salida, "--direccion", join(carpeta, "perfil.txt"), "--voz", "Kore"],
        { env, cwd: carpeta },
        (error, stdout, stderr) => cumplir({ codigo: error ? 1 : 0, todo: stdout + stderr }),
      ),
    );
    assert.equal(r.codigo, 0, r.todo);
    assert.match(r.todo, /ok .*voz\.wav: [\d.]+ s @ 24000 Hz, tokens: entrada/);
    assert.ok(!r.todo.includes(CLAVE), "la clave no se imprime");
    assert.ok(existsSync(salida));

    const wav = leerWav(salida);
    assert.equal(wav.frecuencia, 24000);
    assert.equal(pedidos.length, 1);
    assert.equal(pedidos[0].clave, CLAVE);
    assert.ok(!pedidos[0].url.includes(CLAVE));
    assert.equal(pedidos[0].cuerpo.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore");
    assert.match(pedidos[0].cuerpo.contents[0].parts[0].text, /^# AUDIO PROFILE: Prueba\n#### TRANSCRIPT\n\nUna dos tres\./);
  } finally {
    servidor.close();
  }
});

test("sin clave la línea de comandos explica de dónde sacarla", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-tts-"));
  writeFileSync(join(carpeta, "guion.txt"), "Hola.\n");
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  const r = await new Promise((cumplir) =>
    execFile(process.execPath, [SCRIPT, "--texto", join(carpeta, "guion.txt"), "--salida", join(carpeta, "v.wav"), "--voz", "Kore"], { env, cwd: carpeta },
      (error, stdout, stderr) => cumplir({ codigo: error ? 1 : 0, todo: stdout + stderr })),
  );
  assert.equal(r.codigo, 1);
  assert.match(r.todo, /Falta la clave de Gemini/);
});

test("sin --voz la línea de comandos no elige una por la persona", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-tts-"));
  writeFileSync(join(carpeta, "guion.txt"), "Hola.\n");
  const r = await new Promise((cumplir) =>
    execFile(process.execPath, [SCRIPT, "--texto", join(carpeta, "guion.txt"), "--salida", join(carpeta, "v.wav")], { cwd: carpeta },
      (error, stdout, stderr) => cumplir({ codigo: error ? 1 : 0, todo: stdout + stderr })),
  );
  assert.equal(r.codigo, 1);
  assert.match(r.todo, /Falta --voz/);
});

test("parecePasada detecta una voz con frases de más y deja pasar una normal", () => {
  const texto = "Revisar el correo cada diez minutos te roba una hora al día."; // 12 palabras
  assert.equal(parecePasada(5, texto), false);
  assert.equal(parecePasada(8, texto), false);
  assert.equal(parecePasada(24, texto), true);
});
