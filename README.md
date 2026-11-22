# Resistência dos Materiais 1: estudos para a 3ª EE

Site estático (HTML + CSS + JavaScript puro, sem build) para estudar vigas, pórticos, treliças e tensão/deformação, com:

- **Passo a passo** dos exercícios das listas e provas (reações, diagramas N, V, M, método dos nós);
- **Treino corrigido** com exercícios aleatórios;
- **Simulado da 3ª EE** no formato "ache o erro" (inclui as provas reais de 2026.1, manhã e noite);
- **Laboratório** do círculo de Mohr e da barra axial composta.

## Publicar no GitHub Pages

1. Crie um repositório (ex.: `resmat-1-3EE`) e envie **o conteúdo desta pasta** (`index.html` na raiz).
2. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Em ~1 minuto o site fica em `https://SEU-USUARIO.github.io/resmat-1-3EE/`.

## Testar no computador

Abra `index.html` direto no navegador, ou rode um servidor local:

```
python -m http.server 8000
```

e acesse http://localhost:8000.

## Estrutura

| Arquivo | Função |
|---|---|
| `assets/engine.js` | Resolve qualquer viga/pórtico/treliça isostática (reações, N, V, M) e gera o texto do passo a passo |
| `assets/data.js` | Exercícios das listas e provas (geometria e cargas) |
| `assets/gen.js` | Geradores de exercícios aleatórios no estilo das provas |
| `assets/draw.js` | Desenho em SVG das estruturas e diagramas |
| `assets/sim.js` | Simulador "ache o erro" |
| `assets/tensao.js` | Tensão/deformação, estado de tensões e Mohr |
| `assets/study.js` | Páginas de estudo (passo a passo e treino) |
