require('dotenv').config();

const express = require('express');
const cors = require('cors');
const emailVerification = require('./lib/email-verification');
const fileVerification = require('./lib/file-verification');
const linkVerification = require('./lib/link-verification');

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(cors());

app.post('/api/analisar-link', async (req, res) => {
  try {
    const { httpStatus = 200, ...response } = await linkVerification.verifyLink(
      req.body?.urlParaAnalisar
    );
    return res.status(httpStatus).json(response);
  } catch (error) {
    console.error('Falha inesperada na verificação de link:', error);
    return res.status(500).json({ erro: 'Não foi possível concluir a verificação do link.' });
  }
});

app.post('/api/analisar-arquivo', async (req, res) => {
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
});

app.post('/api/analisar-email', async (req, res) => {
  try {
    const { httpStatus = 200, ...response } = await emailVerification.verifyEmail(
      req.body?.emailParaAnalisar
    );
    return res.status(httpStatus).json(response);
  } catch (error) {
    console.error('Falha inesperada na verificação de e-mail:', error);
    return res.status(500).json({ erro: 'Não foi possível concluir a verificação de e-mail.' });
  }
});

const PORTA = process.env.SERVER_PORT || 5001;
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORTA, () => {
    console.log(`Servidor SafeClick disponível na porta ${PORTA}`);
  });
}

module.exports = app;
