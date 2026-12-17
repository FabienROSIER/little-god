import { strict as assert } from "node:assert";
import { test } from "node:test";
import { loadPreferences, savePreferences } from "../src/preferences.ts";

test("Le volume et la qualité restent des réglages locaux distincts de la partie", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([["little-god-v1", "partie initiale"]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
    },
  });
  try {
    assert.deepEqual(loadPreferences(), { audio: true, quality: 0 });
    savePreferences({ audio: false, quality: 1 });
    assert.deepEqual(loadPreferences(), { audio: false, quality: 1 });
    assert.equal(values.get("little-god-v1"), "partie initiale");
    const key = [...values.keys()].find((key) => key !== "little-god-v1");
    values.set(key, '{"quality":2,"audio":"false"}');
    assert.deepEqual(loadPreferences(), { audio: true, quality: 2 });
    values.set(key, '{"quality":5,"audio":false}');
    assert.deepEqual(loadPreferences(), { audio: false, quality: 0 });
    values.set(key, '{"quality":1}');
    assert.deepEqual(loadPreferences(), { audio: true, quality: 1 });
    values.set(key, "illisible");
    assert.deepEqual(loadPreferences(), { audio: true, quality: 0 });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("Bloqué");
      },
    });
    assert.deepEqual(loadPreferences(), { audio: true, quality: 0 });
    assert.doesNotThrow(() => savePreferences({ audio: false, quality: 1 }));
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
