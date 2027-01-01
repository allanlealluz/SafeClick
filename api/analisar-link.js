import linkVerification from '../lib/link-verification.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ erro: 'Método não permitido.' });
  }

  try {
    const { httpStatus = 200, ...response } = await linkVerification.verifyLink(
      req.body?.urlParaAnalisar
    );
    return res.status(httpStatus).json(response);
  } catch (error) {
    console.error('Falha inesperada na verificação de link:', error);
    return res.status(500).json({ erro: 'Não foi possível concluir a verificação do link.' });
  }
}
