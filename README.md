# SafeClick

Aplicação para consultar a reputação de links, arquivos e endereços de e-mail.

## Desenvolvimento

Configure as chaves no arquivo `.env` do servidor e execute `npm run dev`:

```text
GOOGLE_API_KEY=...
VIRUSTOTAL_API_KEY=...
HUNTER_API_KEY=...
SERVER_PORT=5001
```

Google Safe Browsing e VirusTotal são consultados para links e, pelo hash, para arquivos. A verificação de e-mail combina DNS com Hunter quando `HUNTER_API_KEY` está configurada. O servidor local aceita os mesmos formatos JSON dos endpoints serverless em `/api`.

As chaves devem permanecer no servidor. URLs são enviadas aos provedores de reputação; endereços de e-mail são enviados ao Hunter quando configurado; o conteúdo de arquivos não é enviado, apenas seu hash SHA-256. Quando uma fonte falha ou não possui histórico, o resultado é apresentado como inconclusivo, não como seguro. Um resultado sem detecções não garante que o conteúdo seja legítimo.
