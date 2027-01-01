const crypto = require('crypto');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const SIGNATURES = [
  { name: 'executável Windows', extensions: ['exe', 'dll', 'scr', 'sys'], bytes: '4d5a', risk: 'warning' },
  { name: 'executável Linux', extensions: ['elf'], bytes: '7f454c46', risk: 'warning' },
  { name: 'PDF', extensions: ['pdf'], bytes: '25504446', risk: 'success' },
  { name: 'imagem PNG', extensions: ['png'], bytes: '89504e47', risk: 'success' },
  { name: 'imagem JPEG', extensions: ['jpg', 'jpeg'], bytes: 'ffd8ff', risk: 'success' },
  { name: 'arquivo ZIP', extensions: ['zip', 'docx', 'xlsx', 'pptx', 'apk'], bytes: '504b0304', risk: 'success' }
];

function decodeFile(payload, filename) {
  if (typeof payload !== 'string' || !payload || typeof filename !== 'string' || !filename.trim()) {
    return { erro: 'Envie um arquivo e seu nome.' };
  }

  if (!/^[a-zA-Z0-9+/]*={0,2}$/.test(payload) || payload.length % 4 !== 0) {
    return { erro: 'O conteúdo do arquivo está em formato inválido.' };
  }

  const buffer = Buffer.from(payload, 'base64');
  if (!buffer.length) return { erro: 'O arquivo está vazio ou em formato inválido.' };
  if (buffer.length > MAX_FILE_SIZE) return { erro: 'O arquivo excede o limite de 10 MB.' };

  return { buffer, filename: filename.trim().slice(0, 255) };
}

async function verifyFile(payload, filename) {
  const decoded = decodeFile(payload, filename);
  if (decoded.erro) return { httpStatus: 400, erro: decoded.erro };

  const { buffer } = decoded;
  const extension = decoded.filename.split('.').pop().toLowerCase();
  const header = buffer.subarray(0, 4).toString('hex');
  const signature = SIGNATURES.find(({ bytes }) => header.startsWith(bytes));
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const detalhes = [{
    criterio: 'Assinatura SHA-256',
    status: 'info',
    mensagem: hash
  }];

  let statusFinal = 'warning';
  if (signature) {
    const matchesExtension = signature.extensions.includes(extension);
    const disguisedExecutable = signature.name.startsWith('executável') && !matchesExtension;
    const signatureStatus = disguisedExecutable ? 'danger' : signature.risk;
    if (signatureStatus === 'danger') statusFinal = 'danger';
    detalhes.push({
      criterio: 'Formato real do arquivo',
      status: signatureStatus,
      mensagem: disguisedExecutable
        ? `O conteúdo corresponde a um ${signature.name}, mas o nome indica .${extension}.`
        : `Assinatura compatível com ${signature.name}. A assinatura, por si só, não confirma que o arquivo seja seguro.`
    });
  } else {
    detalhes.push({
      criterio: 'Formato real do arquivo',
      status: 'warning',
      mensagem: 'O formato não foi identificado pelas assinaturas locais disponíveis.'
    });
  }

  const reputation = await checkVirusTotal(hash);
  detalhes.push(reputation.detail);

  if (reputation.status === 'danger') {
    statusFinal = 'danger';
  } else if (statusFinal !== 'danger' && (reputation.status !== 'success' || signature?.risk === 'danger')) {
    statusFinal = 'warning';
  } else if (statusFinal !== 'danger' && signature) {
    statusFinal = 'safe';
  }

  const mensagem = statusFinal === 'danger'
    ? 'Há detecções de malware ou divergência entre o nome e o conteúdo do arquivo.'
    : statusFinal === 'safe'
      ? 'Nenhuma detecção conhecida foi encontrada nas fontes consultadas. Isso não garante que o arquivo seja seguro.'
      : 'Não há dados suficientes para confirmar a segurança deste arquivo.';

  return { statusFinal, mensagem, nomeArquivo: decoded.filename, detalhes };
}

async function checkVirusTotal(hash) {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) {
    return {
      status: 'unavailable',
      detail: {
        criterio: 'Reputação VirusTotal',
        status: 'warning',
        mensagem: 'A API não está configurada; a análise depende apenas da assinatura local.'
      }
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`https://www.virustotal.com/api/v3/files/${hash}`, {
      headers: { 'x-apikey': apiKey, Accept: 'application/json' },
      signal: controller.signal
    });

    if (response.status === 404) {
      return {
        status: 'unknown',
        detail: {
          criterio: 'Reputação VirusTotal',
          status: 'warning',
          mensagem: 'O hash não possui análise anterior. O arquivo não foi enviado para análise.'
        }
      };
    }
    if (!response.ok) throw new Error(`VirusTotal API returned ${response.status}`);

    const data = await response.json();
    const stats = data.data?.attributes?.last_analysis_stats;
    if (!stats || !Number.isFinite(stats.malicious) || !Number.isFinite(stats.suspicious)) {
      throw new Error('VirusTotal response did not include analysis statistics');
    }

    if (stats.malicious > 0) {
      return {
        status: 'danger',
        detail: {
          criterio: 'Reputação VirusTotal',
          status: 'danger',
          mensagem: `${stats.malicious} mecanismo(s) classificaram o arquivo como malicioso.`
        }
      };
    }
    if (stats.suspicious > 0) {
      return {
        status: 'warning',
        detail: {
          criterio: 'Reputação VirusTotal',
          status: 'warning',
          mensagem: `${stats.suspicious} mecanismo(s) classificaram o arquivo como suspeito.`
        }
      };
    }

    return {
      status: 'success',
      detail: {
        criterio: 'Reputação VirusTotal',
        status: 'success',
        mensagem: 'Nenhuma detecção maliciosa foi encontrada na análise existente.'
      }
    };
  } catch (error) {
    console.error('Falha ao consultar VirusTotal para arquivo:', error.message);
    return {
      status: 'unavailable',
      detail: {
        criterio: 'Reputação VirusTotal',
        status: 'warning',
        mensagem: 'A consulta está temporariamente indisponível.'
      }
    };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { decodeFile, verifyFile };
