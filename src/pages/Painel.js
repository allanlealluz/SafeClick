import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Grid,
  Tab,
  Tabs,
  TextField,
  Typography
} from '@mui/material';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function TabPanel({ children, value, index, ...other }) {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`security-tabpanel-${index}`}
      aria-labelledby={`security-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

export default function Painel() {
  const [tabAtual, setTabAtual] = useState(0);
  const [link, setLink] = useState('');
  const [email, setEmail] = useState('');
  const [arquivo, setArquivo] = useState(null);
  const [analiseStatus, setAnaliseStatus] = useState(null);
  const [mensagem, setMensagem] = useState('');
  const [detalhes, setDetalhes] = useState([]);

  const limparResultado = () => {
    setAnaliseStatus(null);
    setMensagem('');
    setDetalhes([]);
  };

  const handleTabChange = (_, newValue) => {
    setTabAtual(newValue);
    limparResultado();
  };

  const analisarLink = async () => {
    const valor = link.trim();
    if (!valor) {
      setAnaliseStatus('warning');
      setMensagem('Informe um link para iniciar a verificação.');
      return;
    }

    let url;
    try {
      url = new URL(/^[a-z][a-z\d+.-]*:/i.test(valor) ? valor : `https://${valor}`);
    } catch {
      setAnaliseStatus('warning');
      setMensagem('Não foi possível interpretar esse endereço. Confira o link e tente novamente.');
      return;
    }

    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
      setAnaliseStatus('warning');
      setMensagem('Informe um endereço web iniciado por http:// ou https://.');
      return;
    }

    limparResultado();
    setAnaliseStatus('loading');
    try {
      const resposta = await fetch('/api/analisar-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlParaAnalisar: url.href })
      });
      await processarResposta(resposta);
    } catch (error) {
      tratarErroConexao(error);
    }
  };

  const analisarArquivo = async () => {
    if (!arquivo) {
      setAnaliseStatus('warning');
      setMensagem('Selecione um arquivo de até 10 MB para iniciar a verificação.');
      return;
    }

    limparResultado();
    setAnaliseStatus('loading');
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const base64 = reader.result.split(',')[1];
        const resposta = await fetch('/api/analisar-arquivo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nomeArquivo: arquivo.name, arquivoBase64: base64 })
        });
        await processarResposta(resposta);
      } catch (error) {
        tratarErroConexao(error);
      }
    };

    reader.onerror = () => {
      setAnaliseStatus('warning');
      setMensagem('Não foi possível ler o arquivo selecionado.');
    };

    reader.readAsDataURL(arquivo);
  };

  const analisarEmail = async () => {
    const valor = email.trim();
    if (!valor) {
      setAnaliseStatus('warning');
      setMensagem('Informe um endereço de e-mail para iniciar a verificação.');
      return;
    }

    limparResultado();
    setAnaliseStatus('loading');
    try {
      const resposta = await fetch('/api/analisar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailParaAnalisar: valor })
      });
      await processarResposta(resposta);
    } catch (error) {
      tratarErroConexao(error);
    }
  };

  const processarResposta = async (resposta) => {
    try {
      const dados = await resposta.json();
      if (!resposta.ok || dados.erro) {
        setAnaliseStatus('warning');
        setMensagem(dados.erro || 'Não foi possível concluir a verificação.');
        setDetalhes([]);
        return;
      }
      setAnaliseStatus(dados.statusFinal);
      setMensagem(dados.mensagem);
      setDetalhes(Array.isArray(dados.detalhes) ? dados.detalhes : []);
    } catch {
      setAnaliseStatus('warning');
      setMensagem('O servidor retornou uma resposta que não pôde ser processada.');
      setDetalhes([]);
    }
  };

  const tratarErroConexao = (error) => {
    console.error('Erro na API de segurança:', error);
    setAnaliseStatus('warning');
    setMensagem('Não foi possível conectar ao serviço de segurança. Verifique a conexão e tente novamente.');
  };

  const atualizarArquivo = (event) => {
    const selecionado = event.target.files?.[0] || null;
    event.target.value = '';
    limparResultado();

    if (selecionado && selecionado.size > MAX_FILE_SIZE) {
      setArquivo(null);
      setAnaliseStatus('warning');
      setMensagem('O arquivo excede o limite de 10 MB. Escolha um arquivo menor.');
      return;
    }

    setArquivo(selecionado);
  };

  const executarFormulario = (event, analisar) => {
    event.preventDefault();
    analisar();
  };

  const statusVisual = {
    safe: { severity: 'success', titulo: 'Nenhuma ameaça conhecida detectada', cor: '#16805d' },
    warning: { severity: 'warning', titulo: 'Verificação inconclusiva ou com alertas', cor: '#a65b00' },
    danger: { severity: 'error', titulo: 'Sinais de risco detectados', cor: '#b42318' }
  };
  const resultadoVisual = statusVisual[analiseStatus] || statusVisual.warning;

  return (
    <Box sx={{ minHeight: '100vh', pb: 8, bgcolor: '#f3f6fb' }}>
      <Box
        sx={{
          pt: { xs: 5, md: 8 },
          pb: { xs: 6, md: 9 },
          background: 'linear-gradient(135deg, #092c4c 0%, #124c72 58%, #167c80 100%)',
          color: '#fff'
        }}
      >
        <Container maxWidth="md">
          <Chip
            label="PROTEÇÃO DIGITAL"
            size="small"
            sx={{ mb: 2, color: '#d7f5ed', bgcolor: 'rgba(255,255,255,.12)', fontWeight: 700 }}
          />
          <Typography variant="h3" sx={{ fontWeight: 800, letterSpacing: '-1.5px', mb: 1.5 }}>
            Verifique antes de confiar
          </Typography>
          <Typography variant="h6" sx={{ maxWidth: 720, fontWeight: 400, color: '#e2edf4', lineHeight: 1.6 }}>
            Consulte links, arquivos e endereços de e-mail em fontes de segurança independentes.
            Um resultado limpo reduz o risco, mas não garante legitimidade.
          </Typography>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ mt: { xs: -3, md: -4 } }}>
        <Card elevation={4} sx={{ overflow: 'hidden', borderRadius: 3 }}>
          <Box sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
            <Tabs
              value={tabAtual}
              onChange={handleTabChange}
              variant="fullWidth"
              aria-label="Tipo de verificação de segurança"
              sx={{
                '& .MuiTab-root': { minHeight: 64, fontWeight: 700, textTransform: 'none' },
                '& .MuiTabs-indicator': { height: 3 }
              }}
            >
              <Tab disabled={analiseStatus === 'loading'} id="security-tab-0" aria-controls="security-tabpanel-0" label="Link ou site" />
              <Tab disabled={analiseStatus === 'loading'} id="security-tab-1" aria-controls="security-tabpanel-1" label="Arquivo" />
              <Tab disabled={analiseStatus === 'loading'} id="security-tab-2" aria-controls="security-tabpanel-2" label="E-mail" />
            </Tabs>
          </Box>

          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            <TabPanel value={tabAtual} index={0}>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
                Consulte a reputação de um link
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                A URL é compartilhada com serviços de proteção contra phishing e malware. Links novos podem não ter histórico.
              </Typography>
              <Box component="form" onSubmit={(event) => executarFormulario(event, analisarLink)}>
                <Box sx={{ display: 'flex', gap: 1.5, flexDirection: { xs: 'column', sm: 'row' } }}>
                  <TextField
                    fullWidth
                    label="Endereço do site"
                    placeholder="exemplo.com ou https://exemplo.com"
                    value={link}
                    disabled={analiseStatus === 'loading'}
                    onChange={(event) => {
                      setLink(event.target.value);
                      limparResultado();
                    }}
                    autoComplete="url"
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    disabled={analiseStatus === 'loading'}
                    sx={{ minWidth: 150, fontWeight: 700 }}
                  >
                    {analiseStatus === 'loading' && tabAtual === 0
                      ? <CircularProgress size={22} color="inherit" />
                      : 'Verificar link'}
                  </Button>
                </Box>
              </Box>
            </TabPanel>

            <TabPanel value={tabAtual} index={1}>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
                Verifique um arquivo pelo seu hash
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                Verificamos o formato e consultamos o hash SHA-256 no VirusTotal. O arquivo não é enviado. Limite: 10 MB.
              </Typography>
              <Box
                component="form"
                onSubmit={(event) => executarFormulario(event, analisarArquivo)}
                sx={{ display: 'flex', gap: 1.5, flexDirection: { xs: 'column', sm: 'row' } }}
              >
                <Button
                  variant="outlined"
                  component="label"
                  disabled={analiseStatus === 'loading'}
                  sx={{
                    flexGrow: 1,
                    minHeight: 56,
                    justifyContent: 'flex-start',
                    px: 2,
                    color: arquivo ? 'primary.main' : 'text.secondary',
                    borderColor: '#c6d0da',
                    textTransform: 'none',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {arquivo ? arquivo.name : 'Selecionar arquivo (máximo 10 MB)'}
                  <input type="file" hidden disabled={analiseStatus === 'loading'} onChange={atualizarArquivo} />
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={analiseStatus === 'loading' || !arquivo}
                  sx={{ minWidth: 150, fontWeight: 700 }}
                >
                  {analiseStatus === 'loading' && tabAtual === 1
                    ? <CircularProgress size={22} color="inherit" />
                    : 'Verificar arquivo'}
                </Button>
              </Box>
            </TabPanel>

            <TabPanel value={tabAtual} index={2}>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
                Confira o domínio e a entregabilidade
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                Combinamos validação DNS com a reputação de um provedor de verificação, quando configurado.
                O endereço pode ser compartilhado com o Hunter para conferir a entregabilidade.
              </Typography>
              <Box component="form" onSubmit={(event) => executarFormulario(event, analisarEmail)}>
                <Box sx={{ display: 'flex', gap: 1.5, flexDirection: { xs: 'column', sm: 'row' } }}>
                  <TextField
                    fullWidth
                    type="email"
                    label="Endereço de e-mail"
                    placeholder="contato@empresa.com.br"
                    value={email}
                    disabled={analiseStatus === 'loading'}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      limparResultado();
                    }}
                    autoComplete="email"
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    disabled={analiseStatus === 'loading'}
                    sx={{ minWidth: 170, fontWeight: 700 }}
                  >
                    {analiseStatus === 'loading' && tabAtual === 2
                      ? <CircularProgress size={22} color="inherit" />
                      : 'Verificar e-mail'}
                  </Button>
                </Box>
              </Box>
            </TabPanel>
          </CardContent>
        </Card>
      </Container>

      {analiseStatus === 'loading' && (
        <Container maxWidth="md" sx={{ mt: 3 }}>
          <Alert severity="info">Consultando as fontes de segurança. Isso pode levar alguns segundos.</Alert>
        </Container>
      )}

      {analiseStatus && analiseStatus !== 'loading' && (
        <Container maxWidth="md" sx={{ mt: 3 }}>
          <Alert
            severity={resultadoVisual.severity}
            sx={{ borderRadius: 2, alignItems: 'flex-start' }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: resultadoVisual.cor }}>
              {resultadoVisual.titulo}
            </Typography>
            <Typography variant="body2">{mensagem}</Typography>
          </Alert>
          {detalhes.length > 0 && (
            <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
              {detalhes.map((item, index) => {
                const cor = item.status === 'success'
                  ? '#16805d'
                  : item.status === 'danger'
                    ? '#b42318'
                    : item.status === 'info'
                      ? '#2369a5'
                      : '#a65b00';
                return (
                  <Grid size={{ xs: 12, sm: 6 }} key={`${item.criterio}-${index}`}>
                    <Card variant="outlined" sx={{ height: '100%', borderLeft: `4px solid ${cor}` }}>
                      <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          {item.criterio}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {item.mensagem}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Container>
      )}

      <Container maxWidth="md" sx={{ mt: 6 }}>
        <Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>
          O que é analisado
        </Typography>
        <Grid container spacing={2}>
          {[
            {
              titulo: 'Links',
              texto: 'Reputação em Google Safe Browsing e VirusTotal. Um link novo pode ainda não ter histórico.',
              fonte: 'Google + VirusTotal'
            },
            {
              titulo: 'Arquivos',
              texto: 'Verificação por hash no VirusTotal. Arquivos inéditos não são automaticamente seguros.',
              fonte: 'VirusTotal'
            },
            {
              titulo: 'E-mails',
              texto: 'Registros DNS e sinais de entregabilidade. E-mail válido não confirma a identidade do remetente.',
              fonte: 'DNS + Hunter'
            }
          ].map((item) => (
            <Grid size={{ xs: 12, md: 4 }} key={item.titulo}>
              <Card variant="outlined" sx={{ height: '100%', borderRadius: 2 }}>
                <CardContent>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: 'primary.main' }}>
                    {item.titulo}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>
                    {item.texto}
                  </Typography>
                  <Chip label={item.fonte} size="small" variant="outlined" />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
}
