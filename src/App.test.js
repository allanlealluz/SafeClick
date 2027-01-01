import { fireEvent, render, screen } from '@testing-library/react';
import Painel from './pages/Painel';
import { normalizeEmail } from '../lib/email-verification';
import { normalizeUrl } from '../lib/link-verification';
import { decodeFile, verifyFile } from '../lib/file-verification';
import { verifyLink } from '../lib/link-verification';

test('exibe as opções de análise e orientações de segurança', () => {
  render(<Painel />);

  expect(screen.getByRole('heading', { name: /verifique antes de confiar/i })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /link ou site/i })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /arquivo/i })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /e-mail/i })).toBeTruthy();
});

test('permite abrir a análise de e-mail', () => {
  render(<Painel />);

  fireEvent.click(screen.getByRole('tab', { name: /e-mail/i }));

  expect(screen.getByLabelText(/endereço de e-mail/i).getAttribute('type')).toBe('email');
});

test('valida os dados antes de consultar provedores externos', () => {
  expect(normalizeEmail(' User@Example.COM ')).toBe('user@example.com');
  expect(normalizeEmail('invalid-address')).toBeNull();
  expect(normalizeUrl('https://example.com/path')).toBe('https://example.com/path');
  expect(normalizeUrl('javascript:alert(1)')).toBeNull();
  expect(decodeFile('TVo=', 'imagem.png').buffer.toString()).toBe('MZ');
  expect(decodeFile('not-base64', 'arquivo.txt').erro).toBeTruthy();
});

test('não classifica resultados sem histórico ou sem provedores como seguros', async () => {
  const previousKeys = {
    google: process.env.GOOGLE_API_KEY,
    virusTotal: process.env.VIRUSTOTAL_API_KEY
  };
  delete process.env.GOOGLE_API_KEY;
  delete process.env.VIRUSTOTAL_API_KEY;

  try {
    const linkResult = await verifyLink('https://example.com');
    const fileResult = await verifyFile('aGVsbG8=', 'arquivo.txt');

    expect(linkResult.statusFinal).toBe('warning');
    expect(fileResult.statusFinal).toBe('warning');
  } finally {
    if (previousKeys.google === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = previousKeys.google;
    if (previousKeys.virusTotal === undefined) delete process.env.VIRUSTOTAL_API_KEY;
    else process.env.VIRUSTOTAL_API_KEY = previousKeys.virusTotal;
  }
});

test('sinaliza arquivo executável disfarçado de imagem', async () => {
  const previousKey = process.env.VIRUSTOTAL_API_KEY;
  delete process.env.VIRUSTOTAL_API_KEY;

  try {
    const result = await verifyFile('TVo=', 'imagem.png');
    expect(result.statusFinal).toBe('danger');
  } finally {
    if (previousKey === undefined) delete process.env.VIRUSTOTAL_API_KEY;
    else process.env.VIRUSTOTAL_API_KEY = previousKey;
  }
});
