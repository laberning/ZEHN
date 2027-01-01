// Das Lesen des Ordners `share` des Projekts Keynik: Ausweis als Einstieg, Format 6, die Tastatur-Datei (Tasten, Knöpfe, Ebenen), die Tasten-Datei
// (Einträge, Shift, Ebenentasten, Griffe), welche Griffe das Spiel gelten lässt und die Fehlermeldungen bei unpassenden Dateien. Kennungen und Namen kommen
// aus den Ausweisen und aus den Plätzen der Ebenen, nicht aus dem Test;
// gelesen werden nur die drei JSON-Dateien jeder Belegung, nie eine YAML-Datei.

import { describe, expect, it } from 'vitest';
import { dataOf, identityOf, sourcesOf, textOf, layoutIdsOf } from '../test/keynikFiles.ts';
import { LAYERS, layerKeyToken, tokenFor } from '../test/keyboard.ts';
import { CHAINED } from '../test/keynikVariants.ts';
import { DEFAULT_LAYOUT } from './layoutRegistry.ts';
import { SHARE_FORMAT, describeIdentity, readIdentityFile, readKeynik, layoutIdsIn, type KeynikFiles } from './keynikReader.ts';
import { entryOn, keyAt, keyOn, type KeynikData, type KeynikGrip } from './keynikData.ts';
import { gripProblem, gripShiftHand, isUsable } from './keynikRules.ts';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- die gelesenen Werte sind frei geformt; die Tests ändern sie von Hand

/** Die Standardbelegung: die, an der die Einzelheiten unten geprüft werden */
const LAYOUT_ID = DEFAULT_LAYOUT.id;
const src = (): Record<keyof KeynikFiles, Doc> => sourcesOf(LAYOUT_ID) as never;
const run = (over: Partial<KeynikFiles> = {}): KeynikData => readKeynik({ ...sourcesOf(LAYOUT_ID), ...over }, `${LAYOUT_ID}.identity.json`);
const layer = (data: KeynikData, id: string) => data.layers.find((l) => l.id === id)!;

describe('Keynik: Dateien des Ordners share', () => {
  it('Belegungen findet man an `*.identity.json` im Ordner, nicht an Unterordnern', () => {
    expect(layoutIdsIn(['a.identity.json', 'keyboards/b.identity.json', 'a.yaml', 'c.identity.json'])).toEqual(['a', 'c']);
  });

  it('jede Belegung der Kopien lädt allein aus den drei JSON-Dateien', () => {
    for (const v of layoutIdsOf()) {
      const data = dataOf(v);
      expect(data.id).toBe(v);
      expect(data.keyboard.keys.length).toBeGreaterThan(30);
      expect(data.layers.length).toBe((JSON.parse(textOf(`${v}.identity.json`)) as Doc).layout.layer_count);
      expect(Object.keys(data.typing).length).toBeGreaterThan(70);
    }
  });
});

describe('Keynik: Ausweis (format 6) und Prüfsummen', () => {
  const data0 = dataOf(LAYOUT_ID);
  const identity = (): Doc => JSON.parse(textOf(`${LAYOUT_ID}.identity.json`)) as Doc;
  const file = `${LAYOUT_ID}.identity.json`;

  it('format ungleich 6 bricht ab, in Ausweis, Tasten-Datei und Tastatur-Datei, mit Datei und Wert', () => {
    expect(SHARE_FORMAT).toBe(6);
    const a = identity();
    a.format = 5;
    expect(() => readIdentityFile(a, file)).toThrow(`${file}, format: 5, ZEHN liest nur Format 6`);
    delete a.format;
    expect(() => readIdentityFile(a, file)).toThrow('format: undefined');
    const k = src().keys;
    k.format = 7;
    expect(() => run({ keys: k })).toThrow(`${identityOf(LAYOUT_ID).files.keys}, format: 7, ZEHN liest nur Format 6`);
    const b = src().board;
    b.format = 5;
    expect(() => run({ board: b })).toThrow(`${identityOf(LAYOUT_ID).files.board}, format: 5, ZEHN liest nur Format 6`);
  });

  it('unbekannte Felder in den drei JSON-Dateien werden überlesen (es kommen nur Felder hinzu), ein fehlendes Feld, das ZEHN braucht, nennt Datei und Feld', () => {
    const s = src();
    s.identity.neu = { was: 'auch immer' };
    s.identity.this_layout.neu = 1;
    s.identity.keyboard.neu = 1;
    s.identity.files.neu = 'neu.json';
    s.board.neu = 1;
    s.board.keys[0].neu = 1;
    s.board.layers[0].neu = 1;
    s.keys.neu = 1;
    s.keys.keys[tokenFor(data0, 'Tab')].neu = 1;
    s.keys.keys[tokenFor(data0, 'Tab')].steps[0].neu = 1;
    s.keys.typing.a[0].neu = 1;
    // `files > neu` ist ein Name ohne Prüfsumme; erst `verifyChecksums` verlangt sie
    expect(run(s).keyboard.id).toBe(DEFAULT_LAYOUT.keyboard.id);

    const hash = src().identity;
    delete hash.this_layout.layout_hash;
    expect(() => run({ identity: hash })).toThrow(`${file}, this_layout > layout_hash fehlt`);
    const finger = src().board;
    delete finger.keys[3].finger;
    expect(() => run({ board: finger })).toThrow(`${identityOf(LAYOUT_ID).files.board}, keys > 3 > finger: unbekannter Finger undefined`);
    const typing = src().keys;
    delete typing.typing.a[0].shift;
    expect(() => run({ keys: typing })).toThrow(`${identityOf(LAYOUT_ID).files.keys}, typing > a > 0 > shift fehlt`);
    const shifted = src().keys;
    delete shifted.shifted;
    expect(() => run({ keys: shifted })).toThrow('shifted fehlt oder ist kein Block');
  });

  it('der Ausweis muss zu den Dateien passen: Kennung der Belegung, Kennung der Tastatur, Zahl der Tasten', () => {
    const layout = src().identity;
    layout.layout.id = 'anders';
    expect(() => run({ identity: layout })).toThrow('layout_id: "' + LAYOUT_ID + '", laut Ausweis „anders“');
    const keyboard = src().identity;
    keyboard.keyboard.id = 'anders';
    expect(() => run({ identity: keyboard })).toThrow('keyboard_id: "' + DEFAULT_LAYOUT.keyboard.id + '", laut Ausweis „anders“');
    const count = src().identity;
    count.keyboard.press_count = 99;
    expect(() => run({ identity: count })).toThrow('zählt die Firmware 99 (press_count)');
    const names = src().identity;
    for (const unsafe of ['../geheim.json', '/etc/geheim.json', './geheim.json', 'keyboards/../geheim.json', 'keyboards//geheim.json', 'keyboards\\geheim.json', 'C:/geheim.json']) {
      names.files.keys = unsafe;
      expect(() => readIdentityFile(names, file), unsafe).toThrow('kein Dateiname im Ordner share');
    }
    const sums = src().identity;
    sums.sha256['../geheim.json'] = sums.sha256[sums.files.keys];
    expect(() => readIdentityFile(sums, file)).toThrow('„../geheim.json“ ist kein Dateiname im Ordner share');
  });

  it('der Ausweis braucht kein `layout > short`: der Name genügt', () => {
    expect(identity().layout).not.toHaveProperty('short');
    expect(describeIdentity(readIdentityFile(identity(), file))).toBe(`${data0.identity.name} Fassung ${data0.identity.revision}, Kennzahl ${data0.identity.hash}, Tastatur ${data0.keyboard.id}`);
  });

  it('Prüfsummen im Ausweis: 64 Hexziffern', () => {
    const id = identityOf(LAYOUT_ID);
    const bad = identity();
    bad.sha256[id.files.keys] = 'abc';
    expect(() => readIdentityFile(bad, file)).toThrow(`sha256 > ${id.files.keys}: 64 Hexziffern erwartet`);
  });
});

describe('Keynik: die Tastatur-Datei (board.json)', () => {
  const data = dataOf(LAYOUT_ID);

  it('jede Taste trägt Hand, Reihe, Lage, Finger und Ruhetaste, in der einen Reihenfolge der Dateien', () => {
    const board = src().board;
    expect(data.keyboard.keys).toHaveLength(board.keys.length);
    const kept = ['hand', 'row', 'x', 'y', 'rotation', 'width', 'height', 'finger', 'resting'];
    expect(data.keyboard.keys[0]).toEqual(Object.fromEntries(kept.map((f) => [f, board.keys[0][f]])));
    expect(data.keyboard.size).toEqual(board.size);
    // Reihe für Reihe von oben, links von außen nach innen, dann rechts von innen nach außen
    const order = (board.keys as Doc[]).map((k) => [k.row as number, k.hand === 'left' ? 0 : 1, (k.hand === 'left' ? k.key : -k.key) as number]);
    expect(order).toEqual([...order].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!));
  });

  it('jede Ebene nennt jede Taste (Namen in der Ordnung der Tasten), die Ebenen stehen in der Reihenfolge des Layouts (`order`), in beiden Dateien gleich', () => {
    for (const l of data.layers) expect(l.tokens).toHaveLength(data.keyboard.keys.length);
    expect(data.layers.map((l) => l.order)).toEqual(data.layers.map((_, i) => i));
    expect(data.base).toBe(data.layers.find((l) => l.order === 0)!.id);
    const keys = src().keys;
    expect(data.layers.map((l) => ({ id: l.id, number: l.number, order: l.order, title: l.title, when: l.when }))).toEqual(keys.layers);
    // die Nummern der Firmware sind keine Stelle in der Liste: sie sind eindeutig und dürfen Lücken haben
    expect(new Set(data.layers.map((l) => l.number)).size).toBe(data.layers.length);
  });

  it('die Reihenfolge der Ebenen ist `order`, nicht die Stelle in der Datei: stehen die Ebenen anders, gilt `order`; ohne Grundebene, mit doppelter Nummer oder Ordnung bricht das Lesen ab', () => {
    const shuffled = src();
    shuffled.keys.layers.reverse();
    shuffled.board.layers.reverse();
    expect(run({ keys: shuffled.keys, board: shuffled.board }).layers.map((l) => l.id)).toEqual(data.layers.map((l) => l.id));
    // die Reihenfolge ist die von `order`, nicht die der Nummern: mit umgekehrt vergebenen Nummern bleibt sie
    const renumbered = src();
    for (const doc of [renumbered.keys, renumbered.board]) for (const l of doc.layers) l.number = 31 - l.order;
    expect(run({ keys: renumbered.keys, board: renumbered.board }).layers.map((l) => [l.id, l.number])).toEqual(data.layers.map((l) => [l.id, 31 - l.order]));
    const noBase = src();
    for (const doc of [noBase.keys, noBase.board]) for (const l of doc.layers) l.order += 1;
    expect(() => run({ keys: noBase.keys, board: noBase.board })).toThrow('die Grundebene (order 0) fehlt');
    const twice = src();
    for (const doc of [twice.keys, twice.board]) doc.layers[2].number = doc.layers[1].number;
    expect(() => run({ keys: twice.keys, board: twice.board })).toThrow('number und order müssen je Ebene eindeutig sein');
    const gap = src();
    for (const number of [-1, 32]) {
      const out = src();
      for (const doc of [out.keys, out.board]) doc.layers[4].number = number;
      expect(() => run({ keys: out.keys, board: out.board }), String(number)).toThrow(`number: Nummer 0 bis 31 erwartet, gefunden ${number}`);
    }
    for (const doc of [gap.keys, gap.board]) doc.layers[4].number = 17;
    expect(run({ keys: gap.keys, board: gap.board }).layers.find((l) => l.id === gap.keys.layers[4].id)!.number).toBe(17);
  });

  it('Fehler: ein unbekannter Finger, eine falsche Zahl Namen in einer Ebene, zwei Ebenen mit derselben Ordnung verschieden', () => {
    const board = identityOf(LAYOUT_ID).files.board;
    const finger = src().board;
    finger.keys[2].finger = 'zeh';
    expect(() => run({ board: finger })).toThrow(`${board}, keys > 2 > finger: unbekannter Finger "zeh"`);
    const hand = src().board;
    hand.keys[2].hand = 'oben';
    expect(() => run({ board: hand })).toThrow(`${board}, keys > 2 > hand: left oder right erwartet`);
    const short = src().board;
    short.layers[1].keys.pop();
    expect(() => run({ board: short })).toThrow(`${board}, layers > 1 > keys: ${data.keyboard.keys.length} Tasten erwartet`);
    const title = src().board;
    title.layers[1].title = 'Anders';
    expect(() => run({ board: title })).toThrow('nennen nicht dieselben Ebenen in derselben Ordnung');
    const swapped = src().board;
    [swapped.layers[1].order, swapped.layers[2].order] = [swapped.layers[2].order, swapped.layers[1].order];
    expect(() => run({ board: swapped })).toThrow('nennen nicht dieselben Ebenen in derselben Ordnung');
  });
});

describe('Keynik: die Tasten-Datei (keys.json)', () => {
  const data = dataOf(LAYOUT_ID);

  it('eine Taste ist ein Zeichen, eine benannte Taste, durchlässig, ohne Funktion, eine Ebene halten oder einrasten', () => {
    const base = layer(data, data.base);
    const kinds = new Map<string, string>();
    for (const l of data.layers) for (let i = 0; i < l.tokens.length; i++) kinds.set(keyAt(data, l, i).kind, l.tokens[i]!);
    // die Standardbelegung rastet durch zweimal Tippen ein und hat keine Einrast-Tasten
    expect([...kinds.keys()].sort()).toEqual(['char', 'hold', 'named', 'off', 'transparent']);
    expect(CHAINED.layers.some((l) => l.tokens.some((_, i) => keyAt(CHAINED, l, i).kind === 'lock'))).toBe(true);
    expect(keyAt(data, base, 1)).toEqual({ kind: 'char', token: base.tokens[1] });
    for (const [token, k] of Object.entries(data.layerKeys)) expect(keyOn(data, data.base, token)).toEqual({ kind: k.action, token, layer: k.layer });
    expect(keyOn(data, data.base, 'gibt-es-nicht')).toBeUndefined();
  });

  it('nachgeschlagen wird erst unter layer_send der Ebene, dann unter keys, dann unter chars', () => {
    const [id, tokens] = Object.entries(data.layerSend)[0]!;
    const [token, entry] = Object.entries(tokens)[0]!;
    expect(entryOn(data, id, token)).toBe(entry);
    expect(entryOn(data, data.base, token)).not.toBe(entry); // auf der Grundebene gilt das Zeichen selbst
    const enter = tokenFor(data, 'Enter');
    expect(entryOn(data, data.base, enter)).toBe(data.keys[enter]);
    expect(entryOn(data, data.base, 'a')).toBe(data.chars.a);
  });

  it('ein Zeichen ist eine Position: y ist KeyZ, ein Zeichen mit Shift trägt den Umschalter, Makros haben mehrere Schritte', () => {
    expect(data.chars.y!.steps[0]!.code).toBe('KeyZ');
    expect(data.chars.Y).toBeUndefined(); // große Buchstaben sind keine eigenen Einträge: Shift steht in `shifted` und `typing`
    const entries = Object.values(data.chars);
    expect(entries.some((e) => e.steps.length === 2)).toBe(true);
  });

  it('Tottaste: ein Zeichen, das wartet, hat keinen Text; ^ ist ein Makro aus Tottaste und Leertaste und kommt sofort an', () => {
    const waiting = Object.entries(data.chars).filter(([, e]) => e.text === null);
    expect(waiting.map(([c]) => c)).toContain('´');
    expect(data.chars['^']!.steps).toHaveLength(2);
    expect(data.chars['^']!.text).toBe('^');
  });

  it('typing: je Zeichen die Griffe, beste zuerst; ein Griff ist brauchbar, wenn er keine Tottaste ist, nichts Besonderes braucht und auf jedem System der Belegung ankommt', () => {
    const grips = data.typing.a!;
    expect(grips[0]).toMatchObject({ layer: data.base, shift: false, dead: false });
    expect(isUsable(data, grips[0]!)).toBe(true);
    // ein Tottasten-Griff ist kein brauchbarer Griff
    const grip = (c: string) => data.typing[c]![0]!;
    expect(grip('´').dead).toBe(true);
    expect(isUsable(data, grip('´'))).toBe(false);
    // jedes Pflichtzeichen hat einen Griff; alle bis auf die Tottaste ´ einen brauchbaren
    const unusable = (src().keys.required as string[]).filter((c) => !data.typing[c]!.some((g) => isUsable(data, g)));
    expect(unusable).toEqual(['´']);
  });

  it('together: ein Griff mit Wert ist nicht brauchbar, `null` oder fehlend schon; `combos` der Tasten-Datei wird überlesen', () => {
    const keys = src().keys;
    keys.typing.a[0].together = ['KeyA', 'KeyS'];
    keys.typing.b[0].together = null;
    keys.combos = [{ keys: [1, 2], text: 'x' }];
    const d = run({ keys: keys as never });
    expect(isUsable(d, d.typing.a![0]!)).toBe(false);
    expect(isUsable(data, data.typing.a![0]!)).toBe(true);
    expect(isUsable(d, d.typing.b![0]!)).toBe(true);
    expect(d.typing.b![0]!.together ?? null).toBeNull();
    expect(isUsable(d, d.typing.c![0]!)).toBe(isUsable(data, data.typing.c![0]!));
  });

  it('Griffe: eine Haltetaste genügt; eine Kette aus zwei, Tasten zugleich (`together`), eine Tottaste, NumLock und ein System, das das Zeichen nicht bekommt, machen ihn unbrauchbar', () => {
    const sys = { ...data, systems: ['windows', 'linux'] };
    const grip = (over: Partial<KeynikGrip> = {}): KeynikGrip => ({ layer: data.base, key: 0, shift: false, dead: false, os: ['windows', 'linux'], needs: [], layerKeys: [], press: [0], ...over });
    expect(isUsable(sys, grip())).toBe(true);
    expect(isUsable(sys, grip({ layerKeys: [3], press: [3, 0] }))).toBe(true);
    expect(isUsable(sys, grip({ layerKeys: [3, 4], press: [3, 4, 0] }))).toBe(false); // erst die eine, dann die andere halten: die Kette hat zwei Tasten
    expect(isUsable(sys, grip({ together: [1, 2] }))).toBe(false);
    expect(isUsable(sys, grip({ dead: true }))).toBe(false);
    expect(isUsable(sys, grip({ needs: ['NumLock'] }))).toBe(false);
    expect(isUsable(sys, grip({ os: ['windows'] }))).toBe(false);
  });

  it('shifted: Ergebnis mit Shift je Ebene und Name; `null` heißt, Shift ändert nichts', () => {
    const letters = data.shifted[data.base]!;
    expect(letters.a).toBe('A');
    expect(Object.values(letters).some((v) => v === null)).toBe(true);
    expect(Object.keys(data.shifted).sort()).toEqual(data.layers.map((l) => l.id).sort());
  });

  it('Fehler: ein Name ohne Eintrag nennt Ebene und Taste, eine Ebenentaste mit unbekannter Ebene, ein Griff mit unbekannter Ebene oder Taste, ein Pflichtzeichen ohne Griff, ein Name unter keys und chars', () => {
    const board = src().board;
    board.layers[2].keys[3] = 'Gibtsnicht';
    expect(() => run({ board })).toThrow(`Ebene ${data.layers[2]!.id}, Taste 3: „Gibtsnicht“ kennt die Tasten-Datei nicht`);
    const lk = src().keys;
    lk.layer_keys[Object.keys(lk.layer_keys)[0]!].layer = 'nirgends';
    expect(() => run({ keys: lk })).toThrow('layer: die Ebene „nirgends“ gibt es nicht');
    const gripLayer = src().keys;
    gripLayer.typing.a[0].layer = 'nirgends';
    expect(() => run({ keys: gripLayer })).toThrow('typing > a > 0 > layer: die Ebene „nirgends“ gibt es nicht');
    const gripKey = src().keys;
    gripKey.typing.a[0].key = 999;
    expect(() => run({ keys: gripKey })).toThrow('typing > a > 0 > key: Taste 999 gibt es nicht');
    const missing = src().keys;
    delete missing.typing.ä;
    expect(() => run({ keys: missing })).toThrow('das Zeichen „ä“ steht unter required, aber unter typing nicht');
    const twice = src().keys;
    const tab = tokenFor(data, 'Tab');
    twice.chars[tab] = twice.keys[tab];
    expect(() => run({ keys: twice })).toThrow(`„${tab}“ steht unter keys und unter chars`);
    const sendLayer = src().keys;
    sendLayer.layer_send.nirgends = {};
    expect(() => run({ keys: sendLayer })).toThrow('nennt die Ebene „nirgends“, die es nicht gibt');
  });
});

describe('Keynik: nichts fest verdrahtet', () => {
  it('Kennungen, Namen und Dateinamen kommen aus dem Ausweis: umbenannt, funktioniert dasselbe; auch Ebenen mit anderem Bezeichner', () => {
    const s = src();
    s.identity.keyboard = { ...s.identity.keyboard, id: 'neu-eins' };
    s.identity.files = { ...s.identity.files, keys: 'tasten.json', board: 'brett.json' };
    s.board.keyboard_id = 'neu-eins';
    const data = readKeynik(s as KeynikFiles, 'x.identity.json');
    expect(data.keyboard.id).toBe('neu-eins');
    expect(data.layers).toEqual(dataOf(LAYOUT_ID).layers);
    // eine Ebene heißt anders: alles, was ZEHN liest, folgt dem Bezeichner in den Dateien
    const renamed = JSON.parse(JSON.stringify(src()).replaceAll(`"${LAYERS.symbols.id}"`, '"zeichen"')) as KeynikFiles;
    expect(readKeynik(renamed, 'x.identity.json').layers.map((l) => l.id)).toContain('zeichen');
  });
});

describe('Keynik: innerhalb von Format 6 kommen nur Felder hinzu', () => {
  const file = `${LAYOUT_ID}.identity.json`;
  it('die USB-Kennung steht im Ausweis als Zahlen (`keyboard.usb`) und kommt von dort in die Daten der Tastatur; ohne USB ist sie null', () => {
    for (const v of layoutIdsOf()) {
      const usb = ((JSON.parse(textOf(`${v}.identity.json`)) as Doc).keyboard as Doc).usb as { vendor_id: number; product_id: number };
      expect(Number.isInteger(usb.vendor_id) && Number.isInteger(usb.product_id), v).toBe(true);
      expect(dataOf(v).keyboard.usb, v).toEqual({ vendorId: usb.vendor_id, productId: usb.product_id });
    }
    const none = src().identity;
    none.keyboard.usb = null;
    expect(readIdentityFile(none, file).keyboard.usb).toBeNull();
    expect(run({ identity: none }).keyboard.usb).toBeNull();
    const broken = src().identity;
    broken.keyboard.usb = { vendor_id: 'x', product_id: 4 };
    expect(() => readIdentityFile(broken, file)).toThrow(`${file}, keyboard > usb > vendor_id fehlt oder ist keine ganze Zahl`);
    delete broken.keyboard.usb;
    expect(() => readIdentityFile(broken, file)).toThrow(`${file}, keyboard > usb fehlt oder ist kein Block`);
  });

  it('`press_count` ist alles, was die Firmware als Taste zählt: so viele Einträge hat `keys` der Tastatur-Datei (mit dem Druck der Knöpfe); `key_count` liest ZEHN nicht', () => {
    for (const v of layoutIdsOf()) {
      const press = ((JSON.parse(textOf(`${v}.identity.json`)) as Doc).keyboard as Doc).press_count as number;
      expect(dataOf(v).keyboard.keys.length, v).toBe(press);
    }
    const noKeyCount = src().identity;
    delete noKeyCount.keyboard.key_count;
    expect(() => run({ identity: noKeyCount })).not.toThrow();
  });

  it('jede Taste, die auf einer Ebene stehen kann, trägt `legend` mit `tap` und `name`; Einträge unter `layer_send` haben keine', () => {
    const data = dataOf(LAYOUT_ID);
    expect(data.keys[tokenFor(data, 'Escape')]!.legend).toEqual({ tap: 'Esc', name: 'Esc' });
    expect(data.chars.q!.legend).toEqual({ tap: 'q', name: 'Q' });
    expect(Object.values(data.layerKeys).every((k) => k.legend.tap.length > 0 && k.legend.name.length > 0)).toBe(true);
    for (const entries of Object.values(data.layerSend)) for (const e of Object.values(entries)) expect('legend' in e).toBe(false);
    const missing = src().keys;
    const tab = tokenFor(data, 'Tab');
    delete missing.keys[tab].legend.tap;
    expect(() => run({ keys: missing })).toThrow(`${identityOf(LAYOUT_ID).files.keys}, keys > ${tab} > legend > tap fehlt oder ist kein Text`);
    const noLegend = src().keys;
    const hold = layerKeyToken(data, 'numbers', 'hold');
    delete noLegend.layer_keys[hold].legend;
    expect(() => run({ keys: noLegend })).toThrow(`layer_keys > ${hold} > legend fehlt oder ist kein Block`);
  });

  it('jeder Griff nennt die Kette der Tasten, die man nacheinander hält (`layer_keys`, Tastenindizes); auf der Grundebene ist sie leer, sonst führt sie zur Ebene', () => {
    const data = dataOf(LAYOUT_ID);
    const base = data.layers.find((l) => l.id === data.base)!;
    for (const grips of Object.values(data.typing)) {
      for (const g of grips) {
        if (g.layer === data.base) expect(g.layerKeys).toEqual([]);
        else {
          expect(g.layerKeys.length).toBeGreaterThan(0);
          const last = data.layerKeys[base.tokens[g.layerKeys.at(-1)!]!];
          expect(last?.action).toBe('hold');
          expect(last?.layer).toBe(g.layer);
        }
      }
    }
    const keys = src().keys;
    keys.typing.a[0].layer_keys = [999];
    expect(() => run({ keys })).toThrow('typing > a > 0 > layer_keys > 0: Taste 999 gibt es nicht');
    const gone = src().keys;
    delete gone.typing.a[0].layer_keys;
    expect(() => run({ keys: gone })).toThrow('typing > a > 0 > layer_keys fehlt oder ist keine Liste');
  });

  it('jeder Griff nennt alle Tasten in Druckreihenfolge (`press`): bei Shift zuerst die Umschalttaste, dann die Ebenentasten der Kette, zuletzt die Taste; die Umschalttaste kommt aus den Daten, ZEHN wählt keine', () => {
    for (const v of layoutIdsOf()) {
      const d = dataOf(v);
      for (const [char, grips] of Object.entries(d.typing)) {
        for (const g of grips) {
          expect(g.press.at(-1), `${v} ${char}`).toBe(g.key);
          expect(g.press.slice(g.shift ? 1 : 0, -1), `${v} ${char}`).toEqual(g.layerKeys);
          if (!g.shift) continue;
          const hand = gripShiftHand(d, g);
          // die Hand, in der die Umschalttaste sitzt (Daten der Tastatur), sofern der Griff eine eigene Umschalttaste hat
          if (hand !== undefined) expect(d.keyboard.keys[g.press[0]!]!.hand, `${v} ${char}`).toBe(hand);
        }
      }
    }
    const keys = src().keys;
    keys.typing.a[0].press = [1];
    expect(() => run({ keys })).toThrow('typing > a > 0 > press: die letzte Taste muss die Taste des Griffs sein');
    const unknown = src().keys;
    unknown.typing.a[0].press = [999, unknown.typing.a[0].key];
    expect(() => run({ keys: unknown })).toThrow('typing > a > 0 > press > 0: Taste 999 gibt es nicht');
    const gone = src().keys;
    delete gone.typing.a[0].press;
    expect(() => run({ keys: gone })).toThrow('typing > a > 0 > press fehlt oder ist keine Liste');
  });

  it('die Umschalttaste eines Griffs ist die erste Taste von `press`: bei Großbuchstaben der linken Hand die rechte, bei denen der rechten die linke (die Daten sagen es, ZEHN rechnet es nicht)', () => {
    const d = dataOf(LAYOUT_ID);
    const grip = (c: string) => d.typing[c]!.find((g) => g.layer === d.base)!;
    expect(gripShiftHand(d, grip('A'))).toBe('right');
    expect(gripShiftHand(d, grip('J'))).toBe('left');
    expect(gripShiftHand(d, grip('a'))).toBeUndefined();
    // vertauscht man die Umschalttaste in `press`, wechselt die Hand mit: die Daten entscheiden
    const keys = src().keys;
    const other = d.typing.J![0]!.press[0]!;
    keys.typing.A[0].press = [other, keys.typing.A[0].key];
    expect(gripShiftHand(run({ keys }), run({ keys }).typing.A![0]!)).toBe('left');
    // eine Taste, die keine Umschalttaste ist, macht den Griff unbrauchbar, mit Namen
    const bad = src().keys;
    bad.typing.A[0].press = [bad.typing.A[0].key, bad.typing.A[0].key];
    const dd = run({ keys: bad });
    expect(gripProblem(dd, dd.typing.A![0]!)).toContain('Umschalttaste');
    expect(isUsable(dd, dd.typing.A![0]!)).toBe(false);
  });

  it('`when` einer Ebene (Tasten-Datei): immer da, leer bei den meisten; unbekannte Ebene, die Ebene selbst und die Grundebene brechen das Lesen ab; ohne das Feld bricht es ab', () => {
    const dw = dataOf(LAYOUT_ID);
    const [media, ...more] = dw.layers.filter((l) => l.when.length > 0) as [(typeof dw.layers)[number], ...typeof dw.layers];
    expect(more).toEqual([]);
    expect(media.when.every((id) => dw.layers.some((l) => l.id === id))).toBe(true);
    const bad = (put: (l: Doc, base: string) => void, expected: string): void => {
      const files = src();
      put(files.keys.layers.find((l: Doc) => l.id === media.id), dw.base);
      expect(() => run(files)).toThrow(expected);
    };
    bad((l) => (l.when = ['nirgends']), `layers > ${media.id} > when: die Ebene „nirgends“ gibt es nicht`);
    bad((l) => (l.when = [l.id]), 'ist die Ebene selbst oder die Grundebene');
    bad((l, base) => (l.when = [base]), 'ist die Ebene selbst oder die Grundebene');
    bad((l) => delete l.when, '> when fehlt oder ist keine Liste');
  });

  it('`double_tap_lock`: wahr oder falsch, fehlt es, gilt falsch; die Standardbelegung des Registers sagt wahr', () => {
    expect(DEFAULT_LAYOUT.doubleTapLock).toBe(true);
    const read = (value: unknown) => {
      const keys = src().keys;
      if (value === undefined) delete keys.double_tap_lock;
      else keys.double_tap_lock = value;
      return run({ keys });
    };
    expect(read(true).doubleTapLock).toBe(true);
    expect(read(false).doubleTapLock).toBe(false);
    expect(read(undefined).doubleTapLock).toBe(false);
    for (const wrong of ['ja', 1, null]) expect(() => read(wrong), String(wrong)).toThrow(`${identityOf(LAYOUT_ID).files.keys}, double_tap_lock fehlt oder ist weder wahr noch falsch`);
  });

  it('die Felder `pc`, `combos`, `spec` und `system` der Tasten-Datei liest das Spiel nicht: es braucht sie nicht, und ihr Fehlen ist kein Fehler', () => {
    const keys = src().keys;
    for (const f of ['pc', 'combos', 'spec', 'system']) delete keys[f];
    expect(() => run({ keys })).not.toThrow();
  });

  it('die Reihenfolge der Griffe je Zeichen ist die der Datei (beste zuerst): das Spiel ordnet nichts selbst; die Quelle ordnet gleich lange nach `order` der Ebenen', () => {
    const data = dataOf(LAYOUT_ID);
    const order = (g: KeynikGrip): number => data.layers.find((l) => l.id === g.layer)!.order;
    for (const [c, grips] of Object.entries(data.typing)) {
      for (let i = 1; i < grips.length; i++) if (grips[i - 1]!.press.length === grips[i]!.press.length) expect(order(grips[i - 1]!), c).toBeLessThanOrEqual(order(grips[i]!));
    }
    const several = Object.keys(data.typing).find((c) => data.typing[c]!.length > 1)!;
    const keys = src().keys;
    keys.typing[several].reverse();
    expect(run({ keys }).typing[several]!.map((g) => g.layer)).toEqual([...data.typing[several]!].reverse().map((g) => g.layer));
  });
});
