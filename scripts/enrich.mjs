#!/usr/bin/env node
/**
 * enrich.mjs — one-shot, idempotent enrichment of free-exercise-db:
 *   1. Italian translation (name + instructions), preserving the 1:1
 *      alignment with the English `instructions` array.
 *   2. Physiotherapy classification (`physiotherapy.suitable` + `tags`).
 *
 * Uses the local OpenAI-compatible endpoint. Safe to re-run: exercises that
 * already carry both `translations.it` and `physiotherapy` are skipped unless
 * `--force` is passed.
 *
 * Usage:
 *   node scripts/enrich.mjs [--force] [--limit N] [--only category] [--dry-run]
 *
 * Env:
 *   ENRICH_BASE_URL   default http://127.0.0.1:11434/v1
 *   ENRICH_MODEL      default deepseek-v4.1-flash:cloud
 *   ENRICH_BATCH      exercises per request, default 6
 *   ENRICH_TEMPERATURE default 0.2
 */

import { readdir, readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const EXERCISES_DIR = join(ROOT, "exercises");

const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const DRY_RUN = args.includes("--dry-run");
const LIMIT = numericArg("--limit", Infinity);
const ONLY = stringArg("--only", null);
const CONCURRENCY = numericArg("--concurrency", 2);
const IDS_FILE = stringArg("--ids", null);

function numericArg(flag, fallback) {
  const i = args.indexOf(flag);
  if (i === -1) return fallback;
  const v = Number(args[i + 1]);
  return Number.isFinite(v) ? v : fallback;
}
function stringArg(flag, fallback) {
  const i = args.indexOf(flag);
  if (i === -1) return fallback;
  return args[i + 1] ?? fallback;
}

const BASE_URL = process.env.ENRICH_BASE_URL || "http://127.0.0.1:11434/v1";
const MODEL = process.env.ENRICH_MODEL || "deepseek-v4.1-flash:cloud";
const BATCH = Number(process.env.ENRICH_BATCH || 6);
const TEMPERATURE = Number(process.env.ENRICH_TEMPERATURE || 0.2);

// Canonical key order for the JSON files. New keys are appended after the
// original ones so unrelated diffs stay minimal.
const KEY_ORDER = [
  "name",
  "force",
  "level",
  "mechanic",
  "equipment",
  "primaryMuscles",
  "secondaryMuscles",
  "instructions",
  "category",
  "images",
  "id",
  "translations",
  "physiotherapy",
];

const GLOSSARY = `
Terminologia IT vincolante (usa ESATTAMENTE questi termini):
- Muscoli: abdominals=addominali, abductors=abduttori, adductors=adduttori, biceps=bicipiti, calves=polpacci, chest=pettorali, forearms=avambracci, glutes=glutei, hamstrings=femorali, lats=dorsali, lower back=lombari, middle back=dorsali medi, neck=collo, quadriceps=quadricipiti, shoulders=spalle, traps=trapezi, triceps=tricipiti.
- Attrezzatura: body only=a corpo libero, barbell=bilanciere, dumbbell=manubri, cable=cavi, machine=macchina, kettlebells=kettlebell, bands=elastici, medicine ball=palla medica, exercise ball=fitball, foam roll=foam roller, e-z curl bar=bilanciere EZ, other=altro.
- Verbi/espressioni: Begin/Start=Inizia, Extend=Estendi, Flex=Fletti, Bend=Piega, Lower=Abbassa, Raise/Lift=Solleva, Press/Push=Spingi, Pull=Tira, Rotate=Ruota, Squeeze/Contract=Contrai, Release/Relax=Rilascia, Hold=Mantieni, Return to the starting position=Riporta alla posizione di partenza, Repeat=Ripeti, Reverse the motion=Inverti il movimento, Keep the elbows close to the torso=Mantieni i gomiti vicini al busto, range of motion=range di movimento, Keep your back straight=Mantieni la schiena dritta, Engage your core=Attiva il core.
Stile: italiano tecnico impersonale (imperativo diretto), niente inglese residuo salvo termini tecnici entrati nell'uso (core, stretching, jerk, snatch).
`;

function buildSystemPrompt() {
  return [
    "Sei un fisioterapista e traduttore tecnico italiano specializzato in esercizi terapeutici.",
    "Traduci dall'inglese all'italiano nomi e istruzioni di esercizi, e classifica la loro idoneità fisioterapica.",
    GLOSSARY,
    "REGOLE CRITICHE:",
    "1. L'array italiano delle istruzioni deve avere ESATTAMENTE la stessa lunghezza e lo stesso ordine di quello inglese: una frase italiana per ogni frase inglese.",
    "2. Non aggiungere, togliere o fondere istruzioni.",
    "3. `physio_suitable` = true se l'esercizio è utilizzabile in riabilitazione fisioterapica (mobilizzazione, rinforzo terapeutico, propriocettiva, allungamento, controllo motorio, recupero funzionale); false se è puramente fitness/performance (massimali olimpici, powerlifting competitivo, plyometriche di alto impatto, bodybuilding isolato). In dubbio, false.",
    "4. `physio_tags`: 1-4 tag clinici in italiano minuscolo, scelti tra: ginocchio, anca, caviglia, piede, spalla, gomito, polso, mano, collo, schiena, lombare, core, equilibrio, propriocezione, mobilita, allungamento, forza, stabilizzazione, riabilitazione-post-operatoria, postura, respirazione, deambulazione, controllo-motorio, catena-cinetica, isometria, eccentrica, concentrica, bassa-intensita, carico-progressivo.",
    "Rispondi SOLO con JSON valido, nessun testo o markdown fuori dal JSON.",
    'Formato: {"results":[{"id":"...","name_it":"...","instructions_it":["..."],"physio_suitable":true,"physio_tags":["..."]}]}',
  ].join("\n");
}

async function callModel(messages, attempt = 1) {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: TEMPERATURE,
      max_tokens: 8000,
      messages,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if (attempt < 4 && res.status >= 500) {
      await sleep(1500 * attempt);
      return callModel(messages, attempt + 1);
    }
    throw new Error(`LLM HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

function extractJson(text) {
  if (!text) throw new Error("empty model response");
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("no JSON object in response");
  return JSON.parse(t.slice(start, end + 1));
}

function ordered(obj) {
  const out = {};
  for (const k of KEY_ORDER) if (k in obj) out[k] = obj[k];
  for (const k of Object.keys(obj)) if (!(k in out)) out[k] = obj[k];
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function validateResult(ex, r) {
  if (!r || typeof r.name_it !== "string" || !r.name_it.trim()) {
    throw new Error(`bad name_it for ${ex.id}`);
  }
  if (!Array.isArray(r.instructions_it)) {
    throw new Error(`missing instructions_it for ${ex.id}`);
  }
  if (r.instructions_it.length !== ex.instructions.length) {
    throw new Error(
      `instruction length mismatch for ${ex.id}: got ${r.instructions_it.length}, want ${ex.instructions.length}`,
    );
  }
  // Empty translations are only acceptable where the English source is also
  // empty (a handful of upstream documents contain "" placeholder steps).
  const emptyIndex = r.instructions_it.findIndex(
    (s, i) => (typeof s !== "string" || !s.trim()) && ex.instructions[i]?.trim(),
  );
  if (emptyIndex !== -1) {
    throw new Error(`empty translated instruction for ${ex.id} at index ${emptyIndex}`);
  }
  if (typeof r.physio_suitable !== "boolean") {
    throw new Error(`bad physio_suitable for ${ex.id}`);
  }
  let tags = Array.isArray(r.physio_tags) ? r.physio_tags : [];
  tags = tags
    .filter((t) => typeof t === "string" && t.trim())
    .map((t) => t.trim().toLowerCase());
  return {
    name_it: r.name_it.trim(),
    instructions_it: r.instructions_it.map((s) => s.trim()),
    physio_suitable: r.physio_suitable,
    physio_tags: [...new Set(tags)],
  };
}

async function enrichBatch(exercises) {
  const outcomes = await tryEnrichBatch(exercises);
  const failed = outcomes.filter((o) => o.error);
  if (failed.length === 0) return outcomes;
  // Fallback: one request per failed exercise. Splitting/merging sentences is
  // the usual cause of the 1:1 length mismatch, and a focused single-item
  // prompt with an explicit line-by-line mapping recovers most cases.
  const recovered = new Map();
  for (const { ex } of failed) {
    const single = await tryEnrichBatch([ex], true);
    if (single[0]?.result) recovered.set(ex.id, single[0].result);
  }
  return outcomes.map((o) => {
    if (!o.error) return o;
    const r = recovered.get(o.ex.id);
    return r ? { ex: o.ex, result: r } : o;
  });
}

async function tryEnrichBatch(exercises, strict = false) {
  const payload = exercises.map((e) => ({
    id: e.id,
    name: e.name,
    primaryMuscles: e.primaryMuscles,
    equipment: e.equipment,
    category: e.category,
    instructions: e.instructions,
  }));
  let user = `Traduci e classifica questi esercizi. Rispondi con il JSON richiesto contenente un elemento per ciascun id.\n\n${JSON.stringify(payload)}`;
  if (strict) {
    const count = exercises[0].instructions.length;
    user += `\n\nATTENZIONE: l'array italiano deve contenere ESATTAMENTE ${count} stringhe, una per ciascuna delle ${count} istruzioni inglesi, nello stesso ordine. Non unire né spezzare frasi.`;
  }

  try {
    const raw = await callModel([
      { role: "system", content: buildSystemPrompt() },
      { role: "user", content: user },
    ]);
    const parsed = extractJson(raw);
    const results = Array.isArray(parsed.results) ? parsed.results : [];
    const byId = new Map(results.map((r) => [r.id, r]));
    return exercises.map((ex) => {
      const r = byId.get(ex.id);
      if (!r) return { ex, error: `no result for ${ex.id}` };
      try {
        return { ex, result: validateResult(ex, r) };
      } catch (err) {
        return { ex, error: err.message };
      }
    });
  } catch (err) {
    return exercises.map((ex) => ({ ex, error: `batch failed: ${err.message}` }));
  }
}

async function writeExercise(ex, result) {
  const original = JSON.parse(await readFile(join(EXERCISES_DIR, `${ex.id}.json`), "utf8"));
  const updated = ordered({
    ...original,
    translations: {
      ...(original.translations || {}),
      it: {
        name: result.name_it,
        instructions: result.instructions_it,
      },
    },
    physiotherapy: {
      ...(original.physiotherapy || {}),
      suitable: result.physio_suitable,
      tags: result.physio_tags,
    },
  });
  const content = JSON.stringify(updated, null, 2) + "\n";
  if (DRY_RUN) return content;
  const target = join(EXERCISES_DIR, `${ex.id}.json`);
  const tmp = `${target}.tmp`;
  await writeFile(tmp, content, "utf8");
  await rename(tmp, target);
  return content;
}

function needsEnrichment(ex) {
  if (FORCE) return true;
  const it = ex.translations?.it;
  return !(
    it &&
    typeof it.name === "string" &&
    Array.isArray(it.instructions) &&
    it.instructions.length === ex.instructions.length &&
    typeof ex.physiotherapy?.suitable === "boolean"
  );
}

async function main() {
  await mkdir(EXERCISES_DIR, { recursive: true });
  const files = (await readdir(EXERCISES_DIR))
    .filter((f) => f.endsWith(".json"))
    .sort();

  let idFilter = null;
  if (IDS_FILE) {
    const raw = JSON.parse(await readFile(IDS_FILE, "utf8"));
    idFilter = new Set(Array.isArray(raw) ? raw : []);
  }

  const all = [];
  for (const f of files) {
    const ex = JSON.parse(await readFile(join(EXERCISES_DIR, f), "utf8"));
    if (!ex.id) ex.id = f.replace(/\.json$/, "");
    if (ONLY && ex.category !== ONLY) continue;
    if (idFilter && !idFilter.has(ex.id)) continue;
    all.push(ex);
  }

  const todo = all.filter(needsEnrichment).slice(0, LIMIT);
  console.log(
    `[enrich] model=${MODEL} total=${all.length} todo=${todo.length} batch=${BATCH} force=${FORCE} dry-run=${DRY_RUN}`,
  );

  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));

  let ok = 0;
  let failed = 0;
  const errors = [];
  const queue = [...batches];

  async function worker(id) {
    while (queue.length) {
      const batch = queue.shift();
      const outcomes = await enrichBatch(batch);
      for (const { ex, result, error } of outcomes) {
        if (error) {
          failed++;
          errors.push(`${ex.id}: ${error}`);
          console.error(`[enrich] FAIL ${ex.id}: ${error}`);
          continue;
        }
        try {
          await writeExercise(ex, result);
          ok++;
          console.log(`[enrich] ok ${ex.id} -> ${result.name_it}`);
        } catch (err) {
          failed++;
          errors.push(`${ex.id}: write failed: ${err.message}`);
          console.error(`[enrich] WRITE FAIL ${ex.id}: ${err.message}`);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, CONCURRENCY) }, (_, i) => worker(i)));

  console.log(`\n[enrich] done. ok=${ok} failed=${failed}`);
  if (errors.length) {
    console.log("[enrich] failed ids:\n" + errors.join("\n"));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
