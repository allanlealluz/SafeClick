const dns = require('dns').promises;
const { domainToASCII } = require('url');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DNS_ERRORS_WITHOUT_RECORDS = new Set(['ENODATA', 'ENOTFOUND']);

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;

  const email = value.trim();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return null;

  const [localPart, domain] = email.split('@');
  const asciiDomain = domainToASCII(domain).toLowerCase();
  const labels = asciiDomain.split('.');

  if (
    localPart.length > 64 ||
    !asciiDomain ||
    asciiDomain.length > 253 ||
    labels.some((label) => (
      !label ||
      label.length > 63 ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    ))
  ) {
    return null;
  }

  return `${localPart.toLowerCase()}@${asciiDomain}`;
}

async function hasAddressRecord(domain) {
  for (const resolve of [dns.resolve4, dns.resolve6]) {
    try {
      const records = await resolve(domain);
      if (records.length > 0) return true;
    } catch (error) {
      if (!DNS_ERRORS_WITHOUT_RECORDS.has(error.code)) throw error;
    }
  }

  return false;
}

async function checkDomainMailRouting(domain) {
  try {
    const records = await dns.resolveMx(domain);
    return { status: records.length > 0 ? 'success' : 'warning', hasMx: records.length > 0 };
  } catch (error) {
    if (error.code === 'ENODATA') {
      try {
        const hasFallbackRoute = await hasAddressRecord(domain);
        return { status: hasFallbackRoute ? 'warning' : 'danger', hasMx: hasFallbackRoute };
      } catch {
        return { status: 'warning', hasMx: null };
      }
    }

    if (error.code === 'ENOTFOUND') {
      return { status: 'danger', hasMx: false };
    }

    return { status: 'warning', hasMx: null };
  }
}

async function verifyEmail(input, apiKey = process.env.HUNTER_API_KEY) {
  const email = normalizeEmail(input);
  if (!email) {
    return {
      httpStatus: 400,
      erro: 'Informe um endereço de e-mail válido.'
    };
  }

  const domain = email.slice(email.lastIndexOf('@') + 1);
  const [routing, hunter] = await Promise.all([
    checkDomainMailRouting(domain),
    apiKey ? checkHunter(email, apiKey) : Promise.resolve({ status: 'unavailable' })
  ]);

  const detalhes = [];
  let statusFinal = 'warning';

  if (routing.status === 'success') {
    detalhes.push({
      criterio: 'Roteamento de e-mail (DNS)',
      status: 'success',
      mensagem: 'O domínio possui registros MX configurados para receber e-mails.'
    });
  } else if (routing.status === 'danger') {
    statusFinal = 'danger';
    detalhes.push({
      criterio: 'Roteamento de e-mail (DNS)',
      status: 'danger',
      mensagem: 'O domínio não possui servidores de e-mail ou registros DNS válidos.'
    });
  } else if (routing.hasMx === false) {
    detalhes.push({
      criterio: 'Roteamento de e-mail (DNS)',
      status: 'warning',
      mensagem: 'Não foi possível confirmar registros MX para este domínio.'
    });
  } else {
    detalhes.push({
      criterio: 'Roteamento de e-mail (DNS)',
      status: 'warning',
      mensagem: 'O domínio usa roteamento DNS alternativo ou a consulta DNS está indisponível.'
    });
  }

  if (hunter.status === 'success') {
    const data = hunter.data;
    const mailboxInvalid = data.status === 'invalid' || data.result === 'undeliverable';

    if (mailboxInvalid) {
      statusFinal = statusFinal === 'danger' ? 'danger' : 'warning';
      detalhes.push({
        criterio: 'Verificação de entregabilidade (Hunter)',
        status: 'warning',
        mensagem: 'O provedor não conseguiu confirmar a entregabilidade deste endereço.'
      });
    } else if (data.status === 'valid' && !data.disposable && routing.status === 'success') {
      if (statusFinal !== 'danger') statusFinal = 'safe';
      detalhes.push({
        criterio: 'Verificação de entregabilidade (Hunter)',
        status: 'success',
        mensagem: 'A API confirmou sinais de entregabilidade para este endereço.'
      });
    } else {
      detalhes.push({
        criterio: 'Verificação de entregabilidade (Hunter)',
        status: 'warning',
        mensagem: 'A entregabilidade não pôde ser confirmada com segurança.'
      });
    }

    if (data.disposable) {
      statusFinal = statusFinal === 'danger' ? 'danger' : 'warning';
      detalhes.push({
        criterio: 'Domínio descartável',
        status: 'warning',
        mensagem: 'O endereço usa um serviço de e-mail temporário; isso não confirma fraude, mas reduz a confiabilidade.'
      });
    }

    if (data.webmail) {
      detalhes.push({
        criterio: 'Tipo de provedor',
        status: 'info',
        mensagem: 'Este é um provedor público. Isso, por si só, não indica que a mensagem seja fraudulenta.'
      });
    }

    if (Number.isFinite(data.score)) {
      detalhes.push({
        criterio: 'Pontuação de entregabilidade',
        status: data.score >= 80 ? 'success' : 'warning',
        mensagem: `Pontuação informada pelo provedor: ${data.score}%. Ela estima entregabilidade, não legitimidade.`
      });
    }
  } else {
    detalhes.push({
      criterio: 'Verificação de entregabilidade (Hunter)',
      status: 'warning',
      mensagem: apiKey
        ? 'A consulta ao provedor falhou ou está temporariamente indisponível.'
        : 'A API de entregabilidade não está configurada; análise limitada à validação DNS.'
    });
  }

  const mensagem = statusFinal === 'safe'
    ? 'Os sinais de domínio e entregabilidade parecem consistentes. Isso não garante que uma mensagem seja legítima.'
    : statusFinal === 'danger'
      ? 'Não foi possível confirmar um domínio apto a receber e-mails. Trate o endereço com cautela.'
      : 'Não há dados suficientes para confirmar a segurança ou a entregabilidade deste endereço.';

  return { statusFinal, mensagem, detalhes };
}

async function checkHunter(email, apiKey) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const endpoint = new URL('https://api.hunter.io/v2/email-verifier');
    endpoint.searchParams.set('email', email);
    endpoint.searchParams.set('api_key', apiKey);

    const response = await fetch(endpoint, { signal: controller.signal });
    if (!response.ok) return { status: 'unavailable' };

    const json = await response.json();
    if (json.errors || !json.data || typeof json.data !== 'object') {
      return { status: 'unavailable' };
    }

    return { status: 'success', data: json.data };
  } catch (error) {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { normalizeEmail, verifyEmail };
