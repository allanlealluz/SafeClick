const MAX_URL_LENGTH = 2048;
const THREAT_TYPES = [
  'MALWARE',
  'SOCIAL_ENGINEERING',
  'UNWANTED_SOFTWARE',
  'POTENTIALLY_HARMFUL_APPLICATION'
];

function normalizeUrl(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_URL_LENGTH) return null;

  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

async function verifyLink(input) {
  const url = normalizeUrl(input);
  if (!url) {
    return {
      httpStatus: 400,
      erro: 'Informe uma URL válida usando http:// ou https://.'
    };
  }

  const [google, virusTotal] = await Promise.all([
    checkGoogle(url, process.env.GOOGLE_API_KEY),
    checkVirusTotal(url, process.env.VIRUSTOTAL_API_KEY)
  ]);

  const detalhes = [google.detail, virusTotal.detail];
  let statusFinal = 'warning';
  const detections = google.detected || virusTotal.detected;

  if (detections) {
    statusFinal = 'danger';
  } else if (
    google.status === 'success' &&
    virusTotal.status === 'success' &&
    !virusTotal.suspicious
  ) {
    statusFinal = 'safe';
  }

  const parsedUrl = new URL(url);
  if (parsedUrl.protocol === 'http:') {
    if (statusFinal === 'safe') statusFinal = 'warning';
    detalhes.push({
      criterio: 'Criptografia da conexão',
      status: 'warning',
      mensagem: 'O endereço usa HTTP sem criptografia. Isso não prova que o site seja malicioso, mas não informe dados sensíveis.'
    });
  }

  const mensagem = statusFinal === 'danger'
    ? 'Uma ou mais fontes de segurança sinalizaram esta URL. Evite acessá-la.'
    : statusFinal === 'safe'
      ? 'As fontes consultadas não identificaram ameaças conhecidas. Isso não garante que o site seja seguro.'
      : 'A análise está incompleta ou sem histórico suficiente. Tenha cautela antes de abrir o link.';

  return { statusFinal, mensagem, detalhes };
}

async function checkGoogle(url, apiKey) {
  if (!apiKey) {
    return {
      status: 'unavailable',
      detail: {
        criterio: 'Google Safe Browsing',
        status: 'warning',
        mensagem: 'A API não está configurada; esta fonte não foi consultada.'
      }
    };
  }

  try {
    const response = await fetchWithTimeout(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'safeclick-app', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: THREAT_TYPES,
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url }]
          }
        })
      }
    );

    if (!response.ok) throw new Error(`Google API returned ${response.status}`);
    const data = await response.json();
    const matches = Array.isArray(data.matches) ? data.matches : [];

    return {
      status: 'success',
      detected: matches.length > 0,
      detail: {
        criterio: 'Google Safe Browsing',
        status: matches.length ? 'danger' : 'success',
        mensagem: matches.length
          ? `A URL foi sinalizada em ${matches.length} correspondência(s) de ameaça.`
          : 'Nenhuma ameaça conhecida foi encontrada nesta fonte.'
      }
    };
  } catch (error) {
    console.error('Falha ao consultar Google Safe Browsing:', error.message);
    return {
      status: 'unavailable',
      detail: {
        criterio: 'Google Safe Browsing',
        status: 'warning',
        mensagem: 'A consulta está temporariamente indisponível.'
      }
    };
  }
}

async function checkVirusTotal(url, apiKey) {
  if (!apiKey) {
    return {
      status: 'unavailable',
      detail: {
        criterio: 'VirusTotal',
        status: 'warning',
        mensagem: 'A API não está configurada; esta fonte não foi consultada.'
      }
    };
  }

  try {
    const id = Buffer.from(url).toString('base64url');
    const response = await fetchWithTimeout(`https://www.virustotal.com/api/v3/urls/${id}`, {
      headers: { 'x-apikey': apiKey, Accept: 'application/json' }
    });

    if (response.status === 404) {
      return {
        status: 'unknown',
        detail: {
          criterio: 'VirusTotal',
          status: 'warning',
          mensagem: 'Esta URL não possui análise anterior nesta fonte.'
        }
      };
    }
    if (!response.ok) throw new Error(`VirusTotal API returned ${response.status}`);

    const data = await response.json();
    const stats = data.data?.attributes?.last_analysis_stats;
    if (!stats || !Number.isFinite(stats.malicious) || !Number.isFinite(stats.suspicious)) {
      throw new Error('VirusTotal response did not include analysis statistics');
    }

    const malicious = stats.malicious;
    const suspicious = stats.suspicious;
    const detected = malicious > 0;

    return {
      status: 'success',
      detected,
      suspicious: suspicious > 0,
      detail: {
        criterio: 'VirusTotal',
        status: detected ? 'danger' : suspicious > 0 ? 'warning' : 'success',
        mensagem: detected
          ? `${malicious} mecanismo(s) classificaram a URL como maliciosa.`
          : suspicious > 0
            ? `${suspicious} mecanismo(s) consideraram a URL suspeita.`
            : 'Nenhuma detecção maliciosa foi encontrada nesta análise.'
      }
    };
  } catch (error) {
    console.error('Falha ao consultar VirusTotal:', error.message);
    return {
      status: 'unavailable',
      detail: {
        criterio: 'VirusTotal',
        status: 'warning',
        mensagem: 'A consulta está temporariamente indisponível.'
      }
    };
  }
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { normalizeUrl, verifyLink };
