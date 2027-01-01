import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { defaultAvatar } from '../../content/wardrobe.ts';
import type { Line } from '../../domain/dialog.ts';
import { profile } from '../../test/factories.ts';
import { renderApp } from '../../test/renderApp.tsx';
import { Dialog } from './Dialog.tsx';

const lines: Line[] = [
  {
    speaker: 'ada',
    text: 'Bist du bereit?',
    choices: [
      { id: 'ja', label: 'Ja', text: 'Ja, klar!' },
      { id: 'nein', label: 'Nein', text: 'Nein, danke.' },
    ],
  },
  { speaker: 'kruemel', text: 'Los gehts.' },
];

// der Dialog gehört zur Tastatur des Agenten (Hinweis, Zusatztasten), also braucht er ein Profil
const open = (onDone = vi.fn(), keyboard: 'standard' | 'corne' = 'standard', dialogLines = lines) =>
  renderApp(<Dialog lines={dialogLines} vars={{}} avatar={defaultAvatar('w')} onDone={onDone} />, { profiles: [profile({ keyboard })], select: 'p1' });

describe('Bilderbuch-Dialog', () => {
  it('die eingeblendete Tastatur steht neben der Box; ein Klick auf sie blättert nicht weiter', async () => {
    const withKeys: Line[] = [{ speaker: 'ada', text: 'F und J.', keys: ['KeyF', 'KeyJ'] }, { speaker: 'ada', text: 'Weiter so.' }];
    // die Mini-Tastatur gehört zur Tastatur des Agenten, also braucht der Dialog ein Profil
    const app = await renderApp(<Dialog lines={withKeys} vars={{}} avatar={defaultAvatar('w')} onDone={vi.fn()} />, { profiles: [profile()], select: 'p1' });
    await app.wait(500); // Zeile ganz geschrieben, Tastatur sichtbar
    // die Tastatur steht neben der Box, nicht darin: Die Box rollt innen (overflow) und beschnitte alles über ihrem Rand
    expect(app.container.querySelector('.dialog-dock > .dialog-keys .keyboard')).not.toBeNull();
    expect(app.container.querySelector('.dialog-box .dialog-keys')).toBeNull();
    fireEvent.click(app.container.querySelector('.dialog-keys')!);
    expect(screen.getByText('F und J.')).toBeInTheDocument();
    fireEvent.click(app.container.querySelector('.dialog-box')!);
    await app.wait(500);
    expect(screen.getByText('Weiter so.')).toBeInTheDocument();
  });
  it('setzt den Pixelmaßstab für die Bühne am Dialog selbst', async () => {
    const app = await open();
    expect((app.container.querySelector('.vn') as HTMLElement).style.getPropertyValue('--px')).toMatch(/^\d+(\.\d+)?px$/);
  });
  it('die Box behält ihre Struktur beim Wechsel von Text zu Antworten; Bedienung bleibt', async () => {
    const app = await open();
    const box = app.container.querySelector('.dialog-box')!;
    expect(box.querySelector('.dialog-foot')).not.toBeNull();
    await app.press('{Enter}'); // Antworten erscheinen
    expect(app.container.querySelector('.dialog-box')).toBe(box); // dieselbe Box, nicht neu gebaut
    expect(box.querySelector('.dialog-foot')).toBeNull();
    expect(box.querySelectorAll('.choice')).toHaveLength(2);
    await app.wait(500);
    await app.user.keyboard('2');
    expect(await app.dialogText()).toContain('Nein, danke.');
    expect(app.container.querySelector('.dialog-box')).toBe(box);
  });
  it('zeigt „Weiter“ nur einmal – als Knopf mit Enter-Zeichen', async () => {
    await open();
    expect(screen.getAllByText(/weiter/i)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Weiter ⏎' })).toBeInTheDocument();
  });
  it('erscheinen Antworten, wählt ein schnelles zweites Enter keine ungesehene Antwort', async () => {
    const app = await open();
    await app.press('{Enter}'); // Text sofort ganz zeigen – die Antworten erscheinen
    await app.user.keyboard('{Enter}'); // sofort hinterher: zu schnell
    expect(screen.getByRole('button', { name: /Nein/ })).toBeInTheDocument();
    expect(screen.queryByText('Ja, klar!')).toBeNull();
    await app.press('{Enter}'); // mit Pause: wählt die markierte
    expect(await app.dialogText()).toContain('Ja, klar!');
  });

  it('Zifferntasten: nicht gleich nach dem Erscheinen, nicht gehalten; Pfeile scrollen die Seite nicht', async () => {
    const app = await open();
    await app.press('{Enter}');
    await app.user.keyboard('2'); // zu schnell
    expect(screen.getByRole('button', { name: /Nein/ })).toBeInTheDocument();
    await app.wait(500);
    const held = new KeyboardEvent('keydown', { key: '2', repeat: true, bubbles: true });
    window.dispatchEvent(held);
    await app.wait(0);
    expect(screen.getByRole('button', { name: /Nein/ })).toBeInTheDocument();
    expect(fireEvent.keyDown(window, { key: 'ArrowDown' })).toBe(false); // preventDefault
    expect(screen.getByRole('button', { name: /Nein/ })).toHaveClass('picked');
    await app.user.keyboard('2');
    expect(await app.dialogText()).toContain('Nein, danke.');
  });

  it('Juna und Benno stehen als Figuren auf der Bühne, wenn sie sprechen', async () => {
    const duo: Line[] = [
      { speaker: 'juna', text: 'ICH BIN IM BILDERBUCH.' },
      { speaker: 'benno', text: 'Ohne Hut.' },
    ];
    const app = await renderApp(<Dialog lines={duo} vars={{}} avatar={defaultAvatar('w')} onDone={vi.fn()} />, { profiles: [profile()], select: 'p1' });
    expect(app.container.querySelector('.actor-juna')).toHaveTextContent('Juna');
    expect(app.container.querySelector('.actor-juna')).toHaveClass('active');
    expect(app.container.querySelector('.actor-benno')).toBeNull(); // Benno spricht erst in der zweiten Zeile
    await app.wait(500); // Zeile ganz geschrieben
    await app.press('{Enter}'); // weiter
    expect(app.container.querySelector('.actor-benno')).toHaveTextContent('Benno');
    expect(app.container.querySelector('.actor-benno')).toHaveClass('active');
    expect(app.container.querySelector('.actor-juna')).toHaveClass('dim');
    expect(app.container.querySelector('.dialog-box')).toHaveClass('speaker-benno');
  });

  it('normale Tastatur: gleicher Hinweis, I und K tun nichts', async () => {
    const app = await open();
    await app.press('{Enter}');
    await app.wait(500);
    expect(screen.getByText('Zahl drücken – oder mit ↑ ↓ wählen und Enter')).toBeInTheDocument();
    await app.user.keyboard('k');
    await app.user.keyboard('i');
    expect(screen.getByRole('button', { name: /Ja/ })).toHaveClass('picked');
    expect(screen.getByRole('button', { name: /Nein/ })).not.toHaveClass('picked');
  });

  it('Corne: I und K bewegen die Markierung, Enter wählt; der Hinweis nennt sie; Ziffern gehen weiter', async () => {
    const app = await open(vi.fn(), 'corne');
    await app.press('{Enter}');
    await app.wait(500);
    expect(screen.getByText('Mit I und K wählen, dann Enter ⏎')).toBeInTheDocument();
    await app.user.keyboard('k');
    expect(screen.getByRole('button', { name: /Nein/ })).toHaveClass('picked');
    await app.user.keyboard('I'); // Großbuchstabe gilt gleich
    expect(screen.getByRole('button', { name: /Ja/ })).toHaveClass('picked');
    await app.user.keyboard('k');
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Nein, danke.');
  });

  it('Corne: I und K wählen nie direkt, zählen nicht gehalten, nicht mit Strg und nicht in einem Eingabefeld', async () => {
    const app = await open(vi.fn(), 'corne');
    await app.press('{Enter}');
    await app.wait(500);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: 'k' });
    input.remove();
    await app.wait(0);
    expect(screen.getByRole('button', { name: /Ja/ })).toHaveClass('picked');
    expect(screen.getByRole('button', { name: /Nein/ })).toBeInTheDocument(); // nichts gewählt
  });

  it('Corne: Bewegen mit K geht sofort, Enter gleich nach dem Erscheinen wählt noch nicht (Sperrzeit)', async () => {
    const app = await open(vi.fn(), 'corne');
    await app.press('{Enter}'); // Antworten erscheinen
    await app.user.keyboard('k');
    await app.user.keyboard('{Enter}'); // zu schnell
    expect(screen.getByRole('button', { name: /Nein/ })).toHaveClass('picked');
    expect(screen.queryByText('Nein, danke.')).toBeNull();
  });
});
