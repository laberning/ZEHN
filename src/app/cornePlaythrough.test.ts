// Durchlauf aller Akte mit einem Corne-Agenten über den Store (echter Kurs, echte Story): Jede Szene mit eigenem Text für die Corne wird fällig,
// und der Chat zeigt beim Weiterspielen wie beim erneuten Lesen die Fassung der Corne, nie die der normalen Tastatur.
// Der Gesamtdurchlauf mit der normalen Tastatur (mit Nebenszenen, Fällen und Training) steht in playthrough.test.ts.

import { beforeAll, describe, expect, it } from 'vitest';
import { COURSE } from '../content/course.ts';
import { chatHistory } from '../domain/chat.ts';
import { availableLines, dialogReducer, dialogStart, forKeyboard, type Choice, type Line } from '../domain/dialog.ts';
import { examStory } from '../domain/book.ts';
import { DAY, fixedEnv, profile, soundRecorder } from '../test/factories.ts';
import { cleanTyping, failExamUntilBackdoor, playLessonToMastery } from '../test/scenario.ts';
import { memoryRepository } from '../platform/memoryRepository.ts';
import { createGameStore } from './store.ts';

const LAST_LESSON = COURSE.modules.at(-1)!.lessons.at(-1)!.id;

/** Zeilen mit Fassung (auch in Reaktionen) samt der Antwort, hinter der sie stehen */
const withOn = (lines: readonly Line[], via?: Choice): { line: Line; via?: Choice }[] =>
  lines.flatMap((l) => [...(l.on ? [{ line: l, via }] : []), ...(l.choices ?? []).flatMap((c) => withOn(c.reply ?? [], c))]);

describe('Durchlauf aller Akte mit einem Corne-Agenten', () => {
  const env = fixedEnv();
  const store = createGameStore({ repo: memoryRepository([profile({ keyboard: 'corne' })]), sound: soundRecorder(), env });
  const s = () => store.getState();
  const me = () => s().current!;

  // Nebenszenen kommen im Durchlauf nicht dran (Zufall und Wartezeit); ihre Fassungen prüft `dialogKeyboard.test.ts` und der Gesamttest der Texte
  const fromPlay = () => s().story.scenes.filter((x) => x.trigger.on !== 'side' && withOn(x.lines).length);

  beforeAll(async () => {
    await s().init();
    s().selectProfile('p1');
    for (const m of COURSE.modules) {
      env.advance(DAY);
      for (const { id } of m.lessons) {
        await s().beginLesson(id);
        await playLessonToMastery(store, id);
      }
      await failExamUntilBackdoor(store, m.id);
      expect((await s().recordExam(m.id, cleanTyping('asdf jklö asdf', 200), 8_000)).evaluation.passed, m.id).toBe(true);
    }
    // Bennos Tippstunde bis zur Runde 16 (dort steht eine Zeile mit eigener Fassung)
    for (let i = 0; i < 16; i++) {
      s().beginTraining();
      await s().recordRound(LAST_LESSON, 'tippstunde', cleanTyping('fff jjj ddd kkk', 300), { logStart: me().story.log.length, wasCurrent: false, replay: false, last: true });
    }
  }, 120_000);

  it('die Szenen mit eigenem Text für die Corne sind alle fällig geworden', () => {
    const log = new Set(me().story.log.map((l) => l.id));
    const missing = fromPlay().filter((x) => !log.has(x.id)).map((x) => x.id);
    expect(missing).toEqual([]);
    expect(fromPlay().length).toBeGreaterThanOrEqual(20);
  });

  it('der Chat zeigt jede Zeile mit der Fassung der Corne, nie den normalen Text; auch Reaktionen, nach dem Wählen der Antwort', async () => {
    const problems: string[] = [];
    for (const scene of fromPlay()) {
      const variants = withOn(scene.lines);
      if (!variants.length) continue;
      // ohne gewählte Antwort die Zeilen der Szene, dann je Antwort mit Reaktion mit Fassung die Antwort wählen
      const picks: (Choice | undefined)[] = [undefined, ...new Set(variants.flatMap((v) => (v.via ? [v.via] : [])))];
      for (const pick of picks) {
        if (pick) await s().pickChoice(scene.id, pick.id, true);
        const texts = ['intern', 'kruemel', 'fluestern', 'juna'].flatMap((chat) => chatHistory(me(), s().story, chat as 'intern').filter((m) => m.sceneId === scene.id).map((m) => m.line.text));
        for (const { line, via } of variants) {
          if (via !== pick) continue;
          const v = forKeyboard(line, 'corne').text;
          if (!texts.includes(v)) problems.push(`${scene.id}: fehlt „${v}“`);
          if (v !== line.text && texts.includes(line.text)) problems.push(`${scene.id}: zeigt den normalen Text „${line.text}“`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('Bilderbuch: der Abschluss von Akt 6 antwortet mit der Fassung der Corne', () => {
    const intro = examStory(s().story, 'm6').success;
    const ctx = { keyboard: me().keyboard, owned: new Set<string>(), picks: {} };
    expect(me().keyboard).toBe('corne');
    const ask = availableLines(intro, ctx).find((l) => l.choices?.some((c) => c.id === 'zahlen'))!;
    const state = dialogStart([ask], {}, ctx);
    const chosen = dialogReducer({ ...state, shown: ask.text.length }, { type: 'choose', index: ask.choices!.findIndex((c) => c.id === 'zahlen') });
    expect(chosen.queue.map((l) => l.text).join(' ')).toContain('Links hast du das Geheimfach aufgehalten');
    expect(chosen.queue.map((l) => l.text).join(' ')).not.toContain('Beide Hände, alle Finger');
  });
});
