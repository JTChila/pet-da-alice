# Pet da Alice

Bichinho virtual estilo Tamagotchi para Android, feito para a Alice. Ela monta o próprio pet, desenha partes com o dedo e cuida dele.

## Baixar o jogo

Última versão: [pet-da-alice.apk](../../releases/latest/download/pet-da-alice.apk)

## Arquitetura

- `src/domain`: regras puras e testadas (catálogo de partes, aparência, humor). Não conhecem tela, disco nem Android.
- `src/render`: esqueleto com pontos de encaixe e animação procedural em PixiJS.
- `src/ui`: painéis e editor de desenho.
- `src/adapters`: persistência local.
- `android`: projeto nativo gerado pelo Capacitor.

Decisões registradas no documento de requisitos (ADR-001: Capacitor + PixiJS, condicionado à prova de conceito no Redmi Note 12).

## Desenvolvimento

```bash
npm install
npm run dev        # abre no navegador
npm test           # testes do domínio
```

O APK é gerado pelo GitHub Actions a cada push na `main` e publicado em Releases.
