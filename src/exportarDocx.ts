import * as d from 'docx'

export interface ItemListaDocx {
  rotulo: string
  titulo: string
  folha: number
}

export interface EntradaDocx {
  dados: any
  corpo: HTMLElement[]
  referencias: HTMLElement[]
  fonte: 'Arial' | 'Times New Roman'
  notaApresentacao: string
  sumario: { nivel: number; texto: string; folha: number }[]
  apendices: { tituloFormatado: string; paragrafos: string[] }[]
  anexos: { tituloFormatado: string; paragrafos: string[] }[]
  ehNota: (el: HTMLElement, texto: string) => boolean
  formula: (latex: string) => string
  orientacaoBlocos?: ('retrato' | 'paisagem')[]
  listas?: {
    figuras?: ItemListaDocx[]
    quadros?: ItemListaDocx[]
    tabelas?: ItemListaDocx[]
  }
}

const { AlignmentType: A, Paragraph: P, TextRun: T } = d
const limpar = (s?: string | null) => (s || '').replace(/\s+/g, ' ').trim()
const linhas = (s?: string) => (s || '').split(/\n+/).map(limpar).filter(Boolean)
const SOB = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const paraNumero = (s: string) => Number([...s].map((c) => SOB.indexOf(c)).join(''))
const A4 = { width: 11906, height: 16838 }
const MARGEM = { top: 1701, left: 1701, right: 1134, bottom: 1134, header: 1134, footer: 1134 }
const LARGURA = A4.width - MARGEM.left - MARGEM.right
const ALTURA_UTIL_TWIPS = A4.height - MARGEM.top - MARGEM.bottom

const p = (texto: string, op: any = {}, run: any = {}) =>
  new P({ ...op, children: [new T({ text: texto, ...run })] })
const centro = (texto: string, op: any = {}, run: any = {}) =>
  p(texto, { alignment: A.CENTER, spacing: { line: 240 }, ...op }, run)
const titulo = (texto: string, quebra = true) =>
  centro(texto, { pageBreakBefore: quebra, spacing: { line: 360, after: 360 } }, { bold: true })
const corpoTexto = (texto: string) =>
  p(texto, { alignment: A.JUSTIFIED, indent: { firstLine: 709 } })

function formatarAutorInvertido(nomeCompleto: string): string {
  const limpo = limpar(nomeCompleto)
  if (!limpo) return 'Sobrenome, Nome do autor'
  const partes = limpo.split(/\s+/)
  if (partes.length === 1) return limpo
  const ultimo = partes[partes.length - 1]
  const prenomes = partes.slice(0, -1).join(' ')
  return `${ultimo}, ${prenomes}`
}

function estimarLinhasTexto(texto: string, larguraTwips: number, tamanhoMeioPt = 20): number {
  const larguraPt = larguraTwips / 20
  const fatorCharPt = tamanhoMeioPt * 0.26
  const charsPorLinha = Math.max(12, Math.floor(larguraPt / fatorCharPt))
  return Math.max(1, Math.ceil(limpar(texto).length / charsPorLinha))
}

function runsEquacao(bruta: string, formatadorBase: (latex: string) => string): d.ParagraphChild[] {
  let base = formatadorBase(bruta)
    .replace(/\\bar\{([A-Za-z])\}/g, '$1\u0304')
    .replace(/\\bar([A-Za-z])/g, '$1\u0304')
    .replace(/\\hat\{([A-Za-z])\}/g, '$1\u0302')
    .replace(/\\hat([A-Za-z])/g, '$1\u0302')
    .replace(/\\/g, '')

  const out: d.ParagraphChild[] = []
  const padrao = /(_\{[^}]+\}|_[A-Za-z0-9]+|\^\{[^}]+\}|\^[A-Za-z0-9]+)/g
  let ultimo = 0
  let m: RegExpExecArray | null

  while ((m = padrao.exec(base)) !== null) {
    if (m.index > ultimo) {
      const trecho = base.slice(ultimo, m.index).replace(/[{}]/g, '')
      if (trecho) out.push(new T(trecho))
    }
    const token = m[0]
    if (token.startsWith('_')) {
      const sub = token.slice(1).replace(/^\{|\}$/g, '')
      out.push(new T({ text: sub, subScript: true }))
    } else if (token.startsWith('^')) {
      const sup = token.slice(1).replace(/^\{|\}$/g, '')
      out.push(new T({ text: sup, superScript: true }))
    }
    ultimo = padrao.lastIndex
  }

  if (ultimo < base.length) {
    const resto = base.slice(ultimo).replace(/[{}]/g, '')
    if (resto) out.push(new T(resto))
  }

  return out.length > 0 ? out : [new T(limpar(bruta))]
}

function imagem(img: HTMLImageElement, paisagem = false) {
  const m = img.src.match(/^data:image\/(png|jpe?g|gif|bmp);base64,(.*)$/)
  if (!m) return centro('[Imagem em formato não suportado: use PNG ou JPG]')
  const w = img.naturalWidth || 400
  const h = img.naturalHeight || 300
  const maxL = paisagem ? 700 : 600
  const maxA = paisagem ? 480 : 700
  const escala = Math.min(1, maxL / w, maxA / h)
  return new P({
    alignment: A.CENTER,
    keepNext: true,
    spacing: { line: 240 },
    children: [
      new d.ImageRun({
        type: m[1] === 'png' ? 'png' : m[1] === 'gif' ? 'gif' : m[1] === 'bmp' ? 'bmp' : 'jpg',
        data: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)),
        transformation: { width: Math.round(w * escala), height: Math.round(h * escala) },
      }),
    ],
  })
}

function estimarAlturaLinhaTwips(tr: Element, larguraColunaTwips: number): number {
  const charsPorLinha = Math.max(8, Math.floor((larguraColunaTwips - 160) / 110))
  let maxLinhas = 1
  Array.from(tr.children).forEach((cel) => {
    const txt = limpar(cel.textContent)
    const qtd = Math.max(1, Math.ceil(txt.length / charsPorLinha))
    if (qtd > maxLinhas) maxLinhas = qtd
  })
  return maxLinhas * 260 + 80
}

function construirBlocoTabela(
  cabecalhoTr: Element | undefined,
  linhasTr: Element[],
  quadro: boolean,
  cols: number,
  largura: number,
  linha: any,
  nada: any,
  //lado: any,
  comFechamentoInferior = true,
) {
  const todas = [...(cabecalhoTr ? [cabecalhoTr] : []), ...linhasTr]
  const tracoForte = { style: d.BorderStyle.SINGLE, size: 12, color: '000000' }

  return new d.Table({
    width: { size: largura * cols, type: d.WidthType.DXA },
    columnWidths: Array(cols).fill(largura),
    borders: quadro
      ? {
          top: linha,
          bottom: linha,
          left: linha,
          right: linha,
          insideVertical: linha,
          insideHorizontal: linha,
        }
      : {
          top: tracoForte,
          bottom: comFechamentoInferior ? tracoForte : nada,
          left: nada,
          right: nada,
          insideVertical: nada,
          insideHorizontal: nada,
        },
    rows: todas.map((tr, i) => {
      const ehCab = Boolean(cabecalhoTr && i === 0)
      const ehPrimeira = i === 0
      const ehUltima = i === todas.length - 1
      return new d.TableRow({
        tableHeader: ehCab,
        cantSplit: true,
        children: Array.from(tr.children).map(
          (c) =>
            new d.TableCell({
              width: { size: largura, type: d.WidthType.DXA },
              borders: quadro
                ? {
                    top: linha,
                    bottom: linha,
                    left: linha,
                    right: linha,
                  }
                : {
                    top: ehPrimeira ? tracoForte : nada,
                    left: nada,
                    right: nada,
                    bottom: ehCab
                      ? tracoForte
                      : ehUltima
                        ? comFechamentoInferior
                          ? tracoForte
                          : nada
                        : nada, // MDT/IBGE: sem traços entre as linhas do corpo
                  },
              margins: { left: 80, right: 80 },
              children: [
                p(
                  limpar(c.textContent),
                  { spacing: { line: 240 } },
                  { size: 20, bold: ehCab || c.tagName === 'TH' },
                ),
              ],
            }),
        ),
      })
    }),
  })
}

function tabela(el: HTMLElement, tituloBaseAtual?: string): (d.Table | d.Paragraph)[] {
  const quadro = el.classList.contains('quadro-tabela')
  const trs = Array.from(el.querySelectorAll('tr'))
  if (trs.length === 0) return []

  const cols = Math.max(1, ...trs.map((tr) => tr.children.length))
  const largura = Math.floor(LARGURA / cols)
  const linha = { style: d.BorderStyle.SINGLE, size: 6, color: '000000' }
  const nada = { style: d.BorderStyle.NONE, size: 0, color: 'auto' }
  //const lado = quadro ? linha : nada

  const temCabecalho =
    Array.from(trs[0].children).some((c) => c.tagName === 'TH') || trs.length > 1
  const cabecalhoTr = temCabecalho ? trs[0] : undefined
  const corpoLinhas = temCabecalho ? trs.slice(1) : trs

  const alturaCab = cabecalhoTr ? estimarAlturaLinhaTwips(cabecalhoTr, largura) : 0
  const alturaTotalEstimada =
    alturaCab +
    corpoLinhas.reduce((acc, tr) => acc + estimarAlturaLinhaTwips(tr, largura), 0)

  const orcamentoPrimeiraParte = Math.floor(ALTURA_UTIL_TWIPS * 0.48)
  const orcamentoParteSeguinte = Math.floor(ALTURA_UTIL_TWIPS * 0.64)

  if (corpoLinhas.length < 2 || alturaTotalEstimada <= orcamentoPrimeiraParte) {
    return [
      construirBlocoTabela(
        cabecalhoTr,
        corpoLinhas,
        quadro,
        cols,
        largura,
        linha,
        nada,
        //lado,
        true,
      ),
    ]
  }

  const tituloLimpo = (tituloBaseAtual || '')
    .replace(/\s*\((?:continuação|conclusão)\)\s*$/i, '')
    .trim()

  const fatias: Element[][] = []
  let atual: Element[] = []
  let alturaAtual = alturaCab

  for (const tr of corpoLinhas) {
    const orcamento = fatias.length === 0 ? orcamentoPrimeiraParte : orcamentoParteSeguinte
    const hLinha = estimarAlturaLinhaTwips(tr, largura)
    if (atual.length > 0 && alturaAtual + hLinha > orcamento) {
      fatias.push(atual)
      atual = [tr]
      alturaAtual = alturaCab + hLinha
    } else {
      atual.push(tr)
      alturaAtual += hLinha
    }
  }
  if (atual.length > 0) {
    fatias.push(atual)
  }

  if (fatias.length <= 1) {
    return [
      construirBlocoTabela(
        cabecalhoTr,
        corpoLinhas,
        quadro,
        cols,
        largura,
        linha,
        nada,
        //lado,
        true,
      ),
    ]
  }

  const itens: (d.Table | d.Paragraph)[] = []
  fatias.forEach((fatia, idx) => {
    const temProxima = idx < fatias.length - 1
    const ehContinuacao = idx > 0

    if (ehContinuacao) {
      const sufixo = temProxima ? '(continuação)' : '(conclusão)'
      const rotulo = tituloLimpo ? `${tituloLimpo} ${sufixo}` : sufixo
      itens.push(
        new P({
          spacing: { line: 240, before: 120, after: 80 },
          keepNext: true,
          children: [new T({ text: rotulo, size: 20 })],
        }),
      )
    }

    itens.push(
      construirBlocoTabela(
        cabecalhoTr,
        fatia,
        quadro,
        cols,
        largura,
        linha,
        nada,
        //lado,
        !temProxima,
      ),
    )

    if (temProxima) {
      itens.push(
        new P({
          alignment: A.RIGHT,
          keepLines: true,
          spacing: { line: 240, before: 40, after: 100 },
          children: [new T({ text: '(continua)', size: 20 })],
        }),
      )
    }
  })

  return itens
}



export async function gerarDocx(e: EntradaDocx): Promise<Blob> {
  const dd = e.dados
  const autor = limpar(dd.autor) || 'Nome completo do autor'
  const orientador = limpar(dd.orientador) || '[Nome do orientador]'
  const tituloBase = limpar(dd.titulo) || 'TÍTULO DO TRABALHO'
  const subtituloLimpo = limpar(dd.subtitulo)
  const nomeTitulo = [tituloBase, subtituloLimpo].filter(Boolean).join(': ').toUpperCase()
  const pos = dd.tipoTrabalho === 'Tese' || dd.tipoTrabalho === 'Dissertação'
  const programa = (limpar(dd.programaOuCurso) || '[NOME DO PROGRAMA OU CURSO]').toUpperCase()
  const cidade = limpar(dd.local) || 'Santa Maria, RS'
  const ano = limpar(dd.ano) || '2026'
  const totalFolhasTexto =
    e.sumario.length > 0 ? Math.max(...e.sumario.map((s) => s.folha)) : 31

  // Notas de rodapé reais
  const notas = e.corpo.filter((el) => el.tagName === 'P' && e.ehNota(el, limpar(el.textContent)))
  const footnotes: Record<number, { children: d.Paragraph[] }> = {}
  notas.forEach((el, i) => {
    footnotes[i + 1] = {
      children: [
        p(' ' + limpar(el.textContent).replace(/^[⁰¹²³⁴⁵⁶⁷⁸⁹]+\s*/, ''), {
          style: 'FootnoteText',
        }),
      ],
    }
  })

  const runs = (el: Node, estilo: any = {}): d.ParagraphChild[] =>
    Array.from(el.childNodes).flatMap((no): d.ParagraphChild[] => {
      if (no.nodeType === 3) {
        const texto = (no.textContent || '').replace(/\s+/g, ' ')
        return texto ? [new T({ ...estilo, text: texto })] : []
      }
      const tag = (no as HTMLElement).tagName
      if (tag === 'BR') return [new T({ break: 1 })]
      if (tag === 'SUP') {
        const t = limpar(no.textContent)
        const n = /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(t) ? paraNumero(t) : 0
        if (footnotes[n]) return [new d.FootnoteReferenceRun(n)]
      }
      return runs(no, {
        ...estilo,
        ...(tag === 'STRONG' || tag === 'B' ? { bold: true } : {}),
        ...(tag === 'EM' || tag === 'I' ? { italics: true } : {}),
        ...(tag === 'SUP' ? { superScript: true } : {}),
      })
    })

  // Capa, folha de rosto, ficha catalográfica e folha de aprovação
  const natureza = p(e.notaApresentacao, {
    alignment: A.JUSTIFIED,
    indent: { left: 3969 },
    spacing: { line: 240, before: 2400, after: 560 },
  })
  const orientacao = [
    p(`Orientador(a): ${orientador}`, { indent: { left: 3969 }, spacing: { line: 240 } }),
    ...(limpar(dd.coorientador)
      ? [
          p(`Coorientador(a): ${limpar(dd.coorientador)}`, {
            indent: { left: 3969 },
            spacing: { line: 240 },
          }),
        ]
      : []),
  ]
  const g = { size: 28 }
  const capa = [
    centro('UNIVERSIDADE FEDERAL DE SANTA MARIA', {}, g),
    centro((limpar(dd.centroEnsino) || '[NOME DO CENTRO DE ENSINO]').toUpperCase(), {}, g),
    centro(`${pos ? 'PROGRAMA DE PÓS-GRADUAÇÃO EM' : 'CURSO DE'} ${programa}`, {}, g),
    centro(autor, { spacing: { line: 240, before: 2400 } }, g),
    centro(nomeTitulo, { spacing: { line: 240, before: 2400 } }, { ...g, bold: true }),
  ]
  const rosto = [
    centro(autor),
    centro(nomeTitulo, { spacing: { line: 240, before: 2200 } }, { bold: true }),
    natureza,
    ...orientacao,
  ]

  const larguraFicha = 6800
  const recuoLateralFicha = Math.max(0, Math.floor((LARGURA - larguraFicha) / 2))
  const semBorda = { style: d.BorderStyle.NONE, size: 0, color: 'auto' }
  const bordaFicha = { style: d.BorderStyle.SINGLE, size: 6, color: '222222' }

  const textoCapesPt =
    'O presente trabalho foi realizado com apoio da Coordenação de Aperfeiçoamento de Pessoal de Nível Superior - Brasil (CAPES) - Código de Financiamento 001'
  const textoCapesEn =
    'This study was financed in part by the Coordenação de Aperfeiçoamento de Pessoal de Nível Superior - Brasil (CAPES) - Finance Code 001'
  const textoAvisoFicha =
    'Espaço reservado para incorporação do PDF oficial gerado no Sistema de Geração Automática de Ficha Catalográfica da Biblioteca Central da UFSM.'

  const linhasCaixaFicha = [
    formatarAutorInvertido(autor),
    `${tituloBase}${subtituloLimpo ? `: ${subtituloLimpo}` : ''} / ${autor}. - ${ano}.`,
    `${totalFolhasTexto} f.; 30 cm`,
    `Orientador: ${orientador}`,
    `${dd.tipoTrabalho} (${dd.tipoTrabalho === 'Tese' ? 'doutorado' : 'mestrado'}) - Universidade Federal de Santa Maria, ${limpar(dd.centroEnsino) || 'Centro de Ensino'}, Programa de Pós-Graduação em ${programa}, RS, ${ano}.`,
  ]

  const alturaCaixaFichaEstimada =
    360 +
    linhasCaixaFicha.reduce(
      (acc, l, idx) =>
        acc +
        estimarLinhasTexto(l, larguraFicha - (idx === 0 ? 440 : 760), 20) * 220 +
        (idx === 2 ? 140 : 80),
      0,
    )
  const alturaAvisoEstimada = estimarLinhasTexto(textoAvisoFicha, larguraFicha, 20) * 220 + 220

  const alturaTopoCapesEstimada = dd.bolsistaCapes
    ? estimarLinhasTexto(textoCapesPt, LARGURA * 0.72, 20) * 220 +
      140 +
      estimarLinhasTexto(textoCapesEn, LARGURA * 0.72, 20) * 220 +
      200
    : 0

  const espacoAntesQuadroFicha = Math.max(
    800,
    ALTURA_UTIL_TWIPS -
      alturaTopoCapesEstimada -
      alturaCaixaFichaEstimada -
      alturaAvisoEstimada -
      240,
  )

  const caixaFicha = pos
    ? new d.Table({
        width: { size: larguraFicha, type: d.WidthType.DXA },
        alignment: d.AlignmentType.CENTER,
        layout: d.TableLayoutType.FIXED,
        columnWidths: [larguraFicha],
        borders: {
          top: bordaFicha,
          bottom: bordaFicha,
          left: bordaFicha,
          right: bordaFicha,
          insideHorizontal: semBorda,
          insideVertical: semBorda,
        },
        rows: [
          new d.TableRow({
            cantSplit: true,
            children: [
              new d.TableCell({
                width: { size: larguraFicha, type: d.WidthType.DXA },
                margins: { top: 180, bottom: 180, left: 220, right: 220 },
                children: [
                  p(
                    linhasCaixaFicha[0],
                    { spacing: { line: 220, before: 0, after: 80 } },
                    { size: 20 },
                  ),
                  p(
                    linhasCaixaFicha[1],
                    { indent: { left: 320 }, spacing: { line: 220, after: 80 } },
                    { size: 20 },
                  ),
                  p(
                    linhasCaixaFicha[2],
                    { indent: { left: 320 }, spacing: { line: 220, after: 140 } },
                    { size: 20 },
                  ),
                  p(
                    linhasCaixaFicha[3],
                    { indent: { left: 320 }, spacing: { line: 220, after: 80 } },
                    { size: 20 },
                  ),
                  p(
                    linhasCaixaFicha[4],
                    { indent: { left: 320 }, spacing: { line: 220, after: 0 } },
                    { size: 20 },
                  ),
                ],
              }),
            ],
          }),
        ],
      })
    : null

  const fichaCatalografica: (d.Paragraph | d.Table)[] =
    pos && caixaFicha
      ? [
          ...(dd.bolsistaCapes
            ? [
                centro(
                  textoCapesPt,
                  {
                    indent: { left: 1200, right: 1200 },
                    spacing: { line: 220, after: 140 },
                  },
                  { size: 20 },
                ),
                centro(
                  textoCapesEn,
                  {
                    indent: { left: 1200, right: 1200 },
                    spacing: { line: 220, after: 0 },
                  },
                  { size: 20 },
                ),
              ]
            : []),
          p('', { spacing: { line: 240, before: espacoAntesQuadroFicha, after: 0 } }, { size: 20 }),
          caixaFicha,
          p(
            textoAvisoFicha,
            {
              alignment: A.JUSTIFIED,
              indent: { left: recuoLateralFicha, right: recuoLateralFicha },
              spacing: { line: 220, before: 140, after: 0 },
            },
            { size: 20 },
          ),
        ]
      : []

  const assinatura = (nome: string) =>
    new P({
      alignment: A.CENTER,
      spacing: { line: 240, before: 880, after: 140 },
      keepLines: true,
      children: [new T('_______________________________'), new T({ text: nome, break: 1 })],
    })
  const aprovacao = [
    centro(autor.toUpperCase(), { spacing: { line: 240, before: 360, after: 360 } }, { bold: true }),
    centro(nomeTitulo, { spacing: { line: 240, before: 1300, after: 1300 } }, { bold: true }),
    p(e.notaApresentacao, {
      alignment: A.JUSTIFIED,
      indent: { left: 3969 },
      spacing: { line: 240, before: 240, after: 720 },
    }),
    centro(
      `Aprovada em ${limpar(dd.dataAprovacao)}:`,
      { spacing: { line: 240, before: 560, after: 180 } },
      { bold: true },
    ),
    assinatura(`${orientador} (Presidente/Orientador)`),
    ...[dd.banca1, dd.banca2].map((b) =>
      assinatura(limpar(b) || 'Nome completo, titulação (Instituição)'),
    ),
  ]

  // Estimativa de folha das figuras, quadros e tabelas no corpo textual
  const baseFolhaTexto =
    e.sumario.find((s) => s.nivel === 1 && !/^REFERÊNCIAS$/i.test(s.texto))?.folha ?? 8
  let folhaEstimada = baseFolhaTexto
  let alturaAcumuladaFolha = 0
  const folhasPorLegenda = new Map<string, number>()

  for (const el of e.corpo) {
    const t = limpar(el.textContent)
    if (notas.includes(el) || (!t && el.tagName !== 'TABLE')) continue
    const ehH1 = el.tagName === 'H1'
    const alturaBloco = el.tagName === 'TABLE' ? 4200 : 540
    if (ehH1 && alturaAcumuladaFolha > 0) {
      folhaEstimada += 1
      alturaAcumuladaFolha = 0
    } else if (alturaAcumuladaFolha > 0 && alturaAcumuladaFolha + alturaBloco > ALTURA_UTIL_TWIPS) {
      folhaEstimada += 1
      alturaAcumuladaFolha = 0
    }
    if (/^(Figura|Quadro|Tabela)\s+\d+/i.test(t) && !/\((continuação|conclusão)\)$/i.test(t)) {
      folhasPorLegenda.set(t, folhaEstimada)
    }
    alturaAcumuladaFolha += alturaBloco
  }

  // Demais pré-textuais
  const pre: (d.Paragraph | d.Table | d.TableOfContents)[] = []
  const novaPagina = () => pre.length > 0
  const bloco = (nome: string, itens: d.Paragraph[]) => {
    if (itens.length) pre.push(titulo(nome, novaPagina()), ...itens)
  }
  const solto = (texto: string, autoria?: string) => {
    if (!limpar(texto)) return
    pre.push(
      p(limpar(texto), {
        pageBreakBefore: novaPagina(),
        alignment: A.JUSTIFIED,
        indent: { left: 3969 },
        spacing: { before: 9000 },
      }),
      ...(autoria ? [p(limpar(autoria), { alignment: A.RIGHT })] : []),
    )
  }
  const simples = (s: string) => linhas(s).map((t) => p(t))
  if (dd.incluirErrata) bloco('ERRATA', simples(dd.errataTexto))
  if (dd.incluirDedicatoria) solto(dd.dedicatoriaTexto)
  if (dd.incluirAgradecimentos)
    bloco('AGRADECIMENTOS', linhas(dd.agradecimentosTexto).map(corpoTexto))
  if (dd.incluirEpigrafe) solto(dd.epigrafeTexto, dd.epigrafeAutoria)

  const resumo = (
    nome: string,
    tit: string,
    a: string,
    o: string,
    texto: string,
    rotulo: string,
    chaves: string,
  ) => {
    if (!limpar(texto)) return
    const s = { spacing: { line: 240, after: 240 } }
    bloco(nome, [
      centro(tit, s),
      centro(`${a}: ${autor}`),
      centro(`${o}: ${orientador}`, s),
      p(limpar(texto), { alignment: A.JUSTIFIED, ...s }),
      new P({
        ...s,
        children: [new T({ text: `${rotulo}: `, bold: true }), new T(limpar(chaves))],
      }),
    ])
  }
  resumo(
    'RESUMO',
    nomeTitulo,
    'AUTOR(A)',
    'ORIENTADOR(A)',
    dd.resumoTexto,
    'Palavras-chave',
    dd.palavrasChave,
  )
  resumo(
    'ABSTRACT',
    [dd.tituloIngles, dd.subtituloIngles].map(limpar).filter(Boolean).join(': ').toUpperCase(),
    'AUTHOR',
    'ADVISOR',
    dd.abstractTexto,
    'Keywords',
    dd.keywords,
  )

  const legendasComFolha = (
    prefixoLegenda: string,
    itensEstruturados?: ItemListaDocx[],
  ) => {
    const linhasLista: { texto: string; folha?: number }[] =
      itensEstruturados && itensEstruturados.length > 0
        ? itensEstruturados.map((item) => ({
            texto: item.titulo
              ? `${limpar(item.rotulo)} - ${limpar(item.titulo)}`
              : limpar(item.rotulo),
            folha: item.folha,
          }))
        : e.corpo
            .map((el) => limpar(el.textContent))
            .filter(
              (t) =>
                new RegExp(`^${prefixoLegenda}\\s+\\d+`, 'i').test(t) &&
                !/\((continuação|conclusão)\)$/i.test(t),
            )
            .map((t) => ({
              texto: t,
              folha: folhasPorLegenda.get(t),
            }))

    return linhasLista.map(
      (item) =>
        new P({
          tabStops: [
            {
              type: d.TabStopType.RIGHT,
              position: LARGURA,
              leader: d.LeaderType.DOT,
            },
          ],
          spacing: { line: 240, after: 120 },
          children: [
            new T(item.texto),
            ...(item.folha !== undefined ? [new T(`\t${item.folha}`)] : []),
          ],
        }),
    )
  }

  bloco('LISTA DE FIGURAS', legendasComFolha('Figura', e.listas?.figuras))
  bloco('LISTA DE QUADROS', legendasComFolha('Quadro', e.listas?.quadros))
  bloco('LISTA DE TABELAS', legendasComFolha('Tabela', e.listas?.tabelas))
  if (dd.incluirListaAbreviaturas)
    bloco('LISTA DE ABREVIATURAS E SIGLAS', simples(dd.abreviaturasTexto))
  if (dd.incluirListaSimbolos) bloco('LISTA DE SÍMBOLOS', simples(dd.simbolosTexto))
  if (dd.incluirListaApendices) bloco('LISTA DE APÊNDICES', simples(dd.listaApendicesTexto))
  if (dd.incluirListaAnexos) bloco('LISTA DE ANEXOS', simples(dd.listaAnexosTexto))
  pre.push(
    titulo('SUMÁRIO', novaPagina()),
    new d.TableOfContents('Sumário', {
      hyperlink: true,
      headingStyleRange: '1-4',
      cachedEntries: e.sumario.map((s) => ({
        title: s.nivel <= 2 ? s.texto.toUpperCase() : s.texto,
        level: s.nivel,
        page: s.folha,
      })),
    }),
  )

  // Texto
  const texto: (d.Paragraph | d.Table)[] = []
  const sec = [0, 0, 0, 0]
  let equacao = 0
  let grupo = 0
  let emAlinea = false
  let ultimoTituloTabela = ''
  const orientacaoDoBloco: boolean[] = []
  let paisagemAtual = false
  for (const [idx, el] of e.corpo.entries()) {
    while (orientacaoDoBloco.length < texto.length) orientacaoDoBloco.push(paisagemAtual)
    paisagemAtual = e.orientacaoBlocos?.[idx] === 'paisagem'
    const t = limpar(el.textContent)
    const img = (
      el.tagName === 'IMG' ? el : el.querySelector('img:not(.ProseMirror-separator)')
    ) as HTMLImageElement | null
    if (notas.includes(el) || (!t && !img && el.tagName !== 'TABLE')) continue
    if (/^(Quadro|Tabela)\s+\d+/i.test(t)) {
      ultimoTituloTabela = t
    }
    const alinea = el.classList.contains('mdt-alinea')
    const sub = el.classList.contains('mdt-subalinea')
    if (alinea && !emAlinea) grupo += 1
    emAlinea = alinea || sub
    const h = /^H([1-4])$/.exec(el.tagName)
    if (h) {
      const n = Number(h[1])
      for (let i = 0; i < n - 1; i++) sec[i] ||= 1
      sec[n - 1] += 1
      sec.fill(0, n)
      let nome = t.replace(/^\d+(\.\d+)*\.?\s+/, '')
      if (n <= 2) nome = nome.toUpperCase()
      texto.push(
        p(`${sec.slice(0, n).join('.')} ${nome}`, {
          style: `Heading${n}`,
          pageBreakBefore: n === 1 && texto.length > 0,
        }),
      )
    } else if (img) texto.push(imagem(img, paisagemAtual))
    else if (el.tagName === 'TABLE') texto.push(...tabela(el, ultimoTituloTabela))
    else if (el.classList.contains('mdt-equacao')) {
      equacao += 1
      const brutaEq = el.getAttribute('data-equacao-latex') || t
      texto.push(
        new P({
          tabStops: [
            { type: d.TabStopType.CENTER, position: LARGURA / 2 },
            { type: d.TabStopType.RIGHT, position: LARGURA },
          ],
          spacing: { before: 240, after: 240 },
          children: [
            new T('\t'),
            ...runsEquacao(brutaEq, e.formula),
            new T(`\t(${equacao})`),
          ],
        }),
      )
    } else if (el.tagName === 'BLOCKQUOTE')
      texto.push(
        new P({
          alignment: A.JUSTIFIED,
          indent: { left: 2268 },
          spacing: { line: 240, after: 240 },
          children: runs(el, { size: 20 }),
        }),
      )
    else if (/^(Figura|Quadro|Tabela)\s+\d+|^Fonte:/i.test(t))
      texto.push(
        new P({
          spacing: { line: 240 },
          keepNext: !/^Fonte:/i.test(t),
          children: runs(el, { size: 20 }),
        }),
      )
    else if (alinea || sub)
      texto.push(
        new P({
          alignment: A.JUSTIFIED,
          numbering: { reference: 'alineas', level: sub ? 1 : 0, instance: grupo },
          children: runs(el),
        }),
      )
    else texto.push(new P({ alignment: A.JUSTIFIED, indent: { firstLine: 709 }, children: runs(el) }))
  }
  while (orientacaoDoBloco.length < texto.length) orientacaoDoBloco.push(paisagemAtual)
  // Pós-textuais (usam Título 1 para aparecer no sumário)
  const tituloPos = (nome: string) =>
    p(nome, { style: 'Heading1', alignment: A.CENTER, pageBreakBefore: true })
  const refs = e.referencias.filter((el) => limpar(el.textContent))
  if (refs.length)
    texto.push(
      tituloPos('REFERÊNCIAS'),
      ...refs.map(
        (el) => new P({ spacing: { line: 240, after: 240 }, children: runs(el) }),
      ),
    )
  if (dd.incluirGlossario && limpar(dd.glossarioTexto))
    texto.push(tituloPos('GLOSSÁRIO'), ...linhas(dd.glossarioTexto).map(corpoTexto))
  for (const x of [...e.apendices, ...e.anexos])
    texto.push(tituloPos(x.tituloFormatado), ...x.paragrafos.map(corpoTexto))

  // Rodapé de cidade e ano nas duas últimas linhas úteis das folhas iniciais
  const rodapeLocalAno = (runEstilo: any = {}) => [
    centro(cidade, { spacing: { line: 240, before: 0, after: 0 } }, runEstilo),
    ...(ano
      ? [centro(ano, { spacing: { line: 240, before: 0, after: 0 } }, runEstilo)]
      : []),
  ]
  const vazio = [centro('')]
    const secao = (
    children: any[],
    rodape: d.Paragraph[] = vazio,
    numeroFn?: () => d.Paragraph,
    start?: number,
    paisagem = false,
  ) => ({
    properties: {
      page: {
        size: paisagem ? { ...A4, orientation: d.PageOrientation.LANDSCAPE } : A4,
        margin: MARGEM,
        ...(start ? { pageNumbers: { start } } : {}),
      },
    },
    headers: { default: new d.Header({ children: [numeroFn ? numeroFn() : new P('')] }) },
    footers: { default: new d.Footer({ children: rodape }) },
    children,
  })
  const numero = () =>
    new P({
      alignment: A.RIGHT,
      children: [new T({ children: [d.PageNumber.CURRENT], size: 20 })],
    })
  const estiloTitulo = (bold: boolean, italics = false) => ({
    run: { font: e.fonte, size: 24, bold, italics, color: '000000' },
    paragraph: { spacing: { before: 360, after: 360, line: 360 }, keepNext: true },
  })
const sumarioEstilo = (n: number): d.IParagraphStyleOptions => ({
  id: `TOC${n}`,
  name: `toc ${n}`,
  basedOn: 'Normal',
  next: 'Normal',
  run: { bold: n === 1 || n === 3, italics: n === 4 },
  paragraph: {
    tabStops: [
      {
        type: d.TabStopType.RIGHT,
        position: LARGURA,
        leader: d.LeaderType.DOT,
      },
    ],
  } as d.IParagraphStylePropertiesOptions,
})
  const nivel = (level: number, format: any, formato: string, left: number) => ({
    level,
    format,
    text: formato,
    alignment: A.LEFT,
    style: { paragraph: { indent: { left, hanging: 340 } } },
  })

  const secoesTexto = (() => {
    const grupos: { paisagem: boolean; itens: any[] }[] = []
    texto.forEach((item, i) => {
      const paisagem = orientacaoDoBloco[i] === true
      const ultimo = grupos[grupos.length - 1]
      if (ultimo && ultimo.paisagem === paisagem) ultimo.itens.push(item)
      else grupos.push({ paisagem, itens: [item] })
    })
    return grupos.map((g) => secao(g.itens, vazio, numero, undefined, g.paisagem))
  })()
  const doc = new d.Document({
    features: { updateFields: true },
    footnotes,
    styles: {
      default: {
        document: {
          run: { font: e.fonte, size: 24, language: { value: 'pt-BR' } },
          paragraph: { spacing: { line: 360 } },
        },
        heading1: estiloTitulo(true),
        heading2: estiloTitulo(false),
        heading3: estiloTitulo(true),
        heading4: estiloTitulo(false, true),
      },
      paragraphStyles: [1, 2, 3, 4].map(sumarioEstilo),
    },
    numbering: {
      config: [
        {
          reference: 'alineas',
          levels: [
            nivel(0, d.LevelFormat.LOWER_LETTER, '%1)', 1049),
            nivel(1, d.LevelFormat.BULLET, '–', 1389),
          ],
        },
      ],
    },
    sections: [
      secao(capa, rodapeLocalAno(g)),
      secao(rosto, rodapeLocalAno(), undefined, 1),
      ...(fichaCatalografica.length > 0 ? [secao(fichaCatalografica)] : []),
      secao(aprovacao, rodapeLocalAno()),
      secao(pre),
      //secao(texto, vazio, numero),
      ...secoesTexto,
    ],
  })
  return d.Packer.toBlob(doc)
}