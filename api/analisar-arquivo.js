import fileVerification from '../lib/file-verification.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '15mb'
    }
  }
};

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ erro: 'Método não permitido.' });
  }

  try {
    const { httpStatus = 200, ...response } = await fileVerification.verifyFile(
      req.body?.arquivoBase64,
      req.body?.nomeArquivo
    );
    return res.status(httpStatus).json(response);
  } catch (error) {
    console.error('Falha inesperada na verificação de arquivo:', error);
    return res.status(500).json({ erro: 'Não foi possível concluir a verificação do arquivo.' });
  }
}
