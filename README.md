# FITNSS // BANKAI

Aplicativo **PWA** dinâmico para treinos de esteira com HUD energético, 3 temas trocáveis ao vivo (`Bankai HUD`, `Neon Cyber`, `Pro Sport`), guia por voz/bipes em PT-BR, Wake Lock, histórico com XP/patentes e integração **Bluetooth FTMS (`0x1826`) / FitShow (`0xFFF0`)** calibrada para a **Northmarch M3** (`1–16 km/h` • inclinação `0–12`).

## Como rodar localmente

```bash
npm install
npm run dev
```

Abra `http://localhost:5173/` no navegador.

## Como publicar em HTTPS (para Bluetooth e PWA no celular)

> Web Bluetooth e instalação completa de PWA exigem **HTTPS** fora do `localhost`.

### Opção 1 — Mais rápida (Netlify Drop, sem Git)
1. Rode `npm run build` (a pasta `dist/` já foi gerada!).
2. Acesse [https://app.netlify.com/drop](https://app.netlify.com/drop).
3. Arraste a pasta `dist/` para a página.
4. Pronto! Você recebe um link `https://...netlify.app` na hora.

### Opção 2 — Vercel (com atualização automática via Git)
1. Suba esta pasta para um repositório no GitHub.
2. Acesse [https://vercel.com/new](https://vercel.com/new) e importe o repositório.
3. O arquivo `vercel.json` já configura `npm run build`, pasta `dist/`, rotas SPA e headers do Service Worker.
4. Clique em **Deploy**.

### Opção 3 — Vercel CLI direto do PC
```bash
npx vercel --prod
```

## Como instalar no celular e conectar a Northmarch M3
1. Abra o link `https://...` no **Chrome** (Android) ou no **Bluefy** (iPhone — o Safari não expõe Web Bluetooth).
2. No Chrome: menu (⋮) → **Adicionar à tela inicial** para instalar como app.
3. Ligue a **Northmarch M3** com a **chave de segurança** encaixada e **feche o app FitShow / Kinomap**.
4. Toque em **`BT`** no topo do app → **Conectar Esteira (FTMS / FitShow)**.
5. Para deixar a esteira seguir os blocos e botões `+/-` automaticamente, ative **Controle Remoto FTMS** em **Ajustes** ou no modal Bluetooth.
