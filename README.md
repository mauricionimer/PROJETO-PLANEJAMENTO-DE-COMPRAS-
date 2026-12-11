# Planejamento de Compras · Torre de Controle 3D

Um mundo 3D navegável, com cara de jogo, que mostra **onde está cada pedido de compra** da HPE Automotores, do fornecedor até o estoque do CD de Catalão:

- carga esperando no pátio do fornecedor (Japão, Tailândia, Índia, Europa, EUA, São Paulo);
- navio no mar ou avião no ar;
- descarga no porto ou no aeroporto, e desembaraço na alfândega;
- carreta na estrada;
- doca do CD e entrada no estoque.

Cada embarque (invoice, OC nacional ou grupo de OCs ainda sem invoice) vira um navio, avião, carreta ou pilha de carga. A cor mostra o status: verde no prazo, amarelo em atenção, vermelho atrasado, azul data estimada pelo MRP.

> **Dados de exemplo.** Fornecedores, PNs e formatos de OC e invoice vêm dos documentos do MRP de Pós-Vendas. Datas, quantidades e combinações são inventadas e recalculadas a partir do dia de hoje, para o mundo sempre ter movimento. O mapa é estilizado: posições e distâncias não são reais.

## Como abrir

No Windows, dê dois cliques em **`iniciar.cmd`**. Ele liga um servidor local e abre o navegador em `http://localhost:8765`. Para desligar, feche a janela preta.

Também dá para abrir na mão, de dentro desta pasta:

```
python servidor.py
```

Depois acesse `http://localhost:8765`. O `servidor.py` é o servidor simples do Python com um ajuste: avisa o navegador para não guardar cópia dos arquivos, então cada atualização aparece com um F5 comum. Abrir o `index.html` direto com dois cliques não funciona, porque o navegador bloqueia os modelos 3D fora de um servidor.

O app não precisa de internet nem de instalação: o motor 3D (three.js) e os modelos estão no próprio repositório. Use Chrome ou Edge atualizados.

## Como usar

| Ação | Como |
|---|---|
| Mover o mapa | arrastar com o botão esquerdo, ou W A S D / setas |
| Girar | arrastar com o botão direito, ou Q / E |
| Aproximar | roda do mouse (aproxima para onde o cursor aponta) |
| Ver um pedido | clicar no navio, avião, carreta, carga ou etiqueta; ou clicar na lista à esquerda |
| Ver uma instalação | clicar no nome do porto, aeroporto, CD, São Paulo ou de uma origem |
| Viajar no tempo | barra de baixo: arrastar a data, ▶ para passar o tempo (1, 2 ou 6 horas por segundo, ou 1 dia por segundo; começa em 2 h/s), **Hoje** para voltar |
| Atalhos de câmera | botões no alto: Visão geral, Brasil, Porto, Aeroporto, CD HPE, Origens |

- **Indicadores no topo** (no mar, no ar, na alfândega, na estrada, entram em 7 dias, atrasados): clique para filtrar.
- **Busca:** aceita PN, OC, invoice, fornecedor ou descrição. Exemplo: `1000D103` acha todos os embarques com o motor 4N15 e destaca as linhas no detalhe.
- **Detalhe do pedido:** data de entrada no estoque e faixa de QO, a etapa atual e os 10 marcos da importação (previsão inicial e atual, com os dias de atraso). Também mostra as linhas (OC, linha, programação, item, quantidade). **Seguir** faz a câmera acompanhar o veículo.
- **Gráficos: leve / alta** (botão no alto, à direita): troca a qualidade e lembra a escolha neste computador.
  - O modo **leve** é escolhido sozinho em notebooks com vídeo integrado, como Intel Iris ou UHD.
  - Ele tem menos árvores, sombra mais curta, água simples e sem contorno de seleção, e desenha até 30 quadros por segundo quando o mapa está parado.
  - O modo **alta** tem água com reflexo e contorno no item sob o mouse.

### Endereços que já abrem num ponto

Servem para apresentações e para mandar um link direto:

- `?camera=porto`: abre no porto. Também vale `geral`, `brasil`, `aeroporto`, `hpe` e `origens`.
- `?dia=10`: abre daqui a 10 dias. Use `dia=-20` para 20 dias atrás.
- `?pedido=US501`: abre com a invoice selecionada.
- `?local=hpe`: abre no painel do CD.
- `?tocar=6`: já abre passando o tempo a 6 horas por segundo (`tocar=24` é 1 dia por segundo).
- `?qualidade=leve` ou `?qualidade=alta`: força a qualidade dos gráficos só nesse endereço.

Os parâmetros podem ser combinados, como em `http://localhost:8765/?camera=porto&dia=10&tocar=2`.

## Premissas

- **Chegadas:** marítimo por **Santos**, aéreo por **Viracopos**, rodoviário de fornecedores nacionais saindo de **São Paulo**. Trocar é simples: são nomes e posições em `src/mundo.js`.
- **Etapas** (`src/logistica.js`):
  - Antes do EMB: aguardando embarque.
  - Do EMB ao TRANS: em trânsito.
  - Cerca de 1,5 dia após o TRANS (0,8 no aéreo): descarregando.
  - Até o DESEM: alfândega.
  - Do DESEM ao CHEGA: na estrada.
  - Do CHEGA ao ENTRA: recebimento no CD.
  - Depois do ENTRA: armazenado.
- **Status pelo atraso da armazenagem** (ENTRA atual − ENTRA inicial):
  - mais de 7 dias: atrasado;
  - de 1 a 7 dias: atenção;
  - sem atraso: no prazo.
- **Faixa de QO** igual à da Programação: até 15 dias, 16 a 30 dias, acima de 30 dias.

## Como ligar os dados reais

Todo o mundo é montado a partir de uma lista de **embarques**. Hoje ela sai de `gerarEmbarques(hoje)` em `src/dados-exemplo.js`. Para usar dados reais, basta trocar essa função por uma que leia as OCs, invoices e marcos (do PeopleSoft, de uma planilha exportada ou de uma API) e devolva a mesma estrutura:

```js
{
  id: 'MMCJ-SEA-US501',          // único
  tipo: 'invoice',               // 'invoice' | 'oc' (nacional) | 'estimado' (OCs sem invoice)
  codigo: 'US501',               // número da invoice ou da OC
  modal: 'SEA',                  // 'SEA' | 'AIR' | 'RODO'
  tipoPedido: 'ACO',             // ACO, AEO, NAC...
  fornecedor: 'MMCJ',            // chave em FORNECEDORES
  origem: 'JP',                  // JP, TH, IN, EU, US ou SP
  marcos: [                      // datas em dias desde 1970 (Date.getTime() / 86400000)
    { op: 'EMB', desc: 'Embarque', inicial: 20420, atual: 20420 },
    // TRANS, RETCN, DTA, DAP, PGIMP, REGDI, DESEM, CHEGA, ENTRA
    // (nacional: OC, NF, CHEGA, ENTRA; estimado: só ENTRA)
  ],
  linhas: [
    { oc: '4MBP601V', linha: 41, prog: 4, item: '1000D103', desc: 'MOTOR CJ, PARCIAL - 4N15', qtd: 5 },
  ],
}
```

Os fornecedores ficam em `FORNECEDORES`, no mesmo arquivo. O nome de cada origem aparece nas ilhas do mapa.

## Estrutura

```
index.html            página (HUD) e mapa de importação do three.js
iniciar.cmd           abre o servidor local e o navegador
src/main.js           cena, céu, mar, luz, pós-processamento, câmera, cliques, laço
src/mundo.js          mapa: terra, porto, aeroporto, CD, rotas, estradas e vagas
src/agua.js           mar com ondas, espuma na praia e rastro dos navios
src/vida.js           ambientação: carros, avião decolando, empilhadeiras, radar, gaivotas
src/atores.js         um ator por embarque: veículo, carga, halo de status e etiqueta
src/interface.js      indicadores, busca, filtros, lista, detalhes, linha do tempo
src/logistica.js      regras de etapa, status e faixa de QO
src/dados-exemplo.js  dados de exemplo (trocar pelos reais)
src/procedural.js     peças modeladas no código (guindaste, armazém, torre, pista...)
src/modelos.js        carrega e ajusta os modelos 3D
src/otimizar.js       junta peças paradas para a placa de vídeo desenhar menos vezes
src/estilo.css        visual do HUD
assets/modelos/       modelos 3D (.glb) e creditos.json
vendor/three/         three.js r187 (MIT)
ferramentas/          páginas de apoio: prévia dos modelos, teste rápido da interface e diagnóstico de desempenho
```

Não há etapa de build: os arquivos são servidos como estão (módulos ES e importmap).

## Créditos

Modelos 3D do Poly Pizza (Quaternius, Kenney, Poly by Google, J-Toastie, KolosStudios, Alex Safayan). Lista completa e licenças em [CREDITOS.md](CREDITOS.md) e no botão **Créditos** do app.
