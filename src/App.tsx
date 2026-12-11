import { useEffect, useRef, useState } from 'react'
import { Extension, Mark, Node as TiptapNode } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import katex from 'katex'
import { gerarDocx } from './exportarDocx'
import {
  excluirDocumento,
  lerDocumento,
  lerEstadoAbas,
  listarMetadados,
  novoIdDocumento,
  salvarDocumento,
  salvarEstadoAbas,
  type DocumentoSalvo,
  type MetaDocumento,
} from './biblioteca'
import 'katex/dist/katex.min.css'
import {
  BookOpen,
  Bold,
  Files,
  Library,
  Moon,
  PanelLeft,
  PenLine,
  Sun,
  BookMarked,
  Columns,
  CornerDownRight,
  Download,
  FileDown,
  FileText,
  FolderOpen,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Highlighter,
  Image as ImageIcon,
  Italic,
  LayoutGrid,
  List,
  ListTree,
  MinusSquare,
  Plus,
  Quote,
  RotateCw,
  Rows,
  Sigma,
  Table as TableIcon,
  Trash2,
  Type,
} from 'lucide-react'

const STORAGE_KEY = 'editor_mdt_ufsm_rascunho_v1'
const REF_STORAGE_KEY = 'editor_mdt_ufsm_referencias_v1'
const META_STORAGE_KEY = 'editor_mdt_ufsm_metadados_v1'
const ORIENTACAO_STORAGE_KEY = 'editor_mdt_ufsm_orientacao_paginas_v1'

const ALTURA_UTIL_RETRATO_PX = 780
const ALTURA_UTIL_PAISAGEM_PX = 520
const ALTURA_UTIL_REFERENCIAS_PX = 740

const SOBRESCRITOS = ['¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '¹⁰']

function formatarSobrescrito(numero: number): string {
  if (numero >= 1 && numero <= SOBRESCRITOS.length) {
    return SOBRESCRITOS[numero - 1]
  }
  return `(${numero})`
}

function indiceParaLetra(indice: number): string {
  let n = indice
  let resultado = ''
  while (n >= 0) {
    resultado = String.fromCharCode((n % 26) + 65) + resultado
    n = Math.floor(n / 26) - 1
  }
  return resultado
}

function ehBlocoNotaRodape(el: HTMLElement, textoBloco: string): boolean {
  if (!textoBloco) return false
  if (el.classList.contains('nota-rodape-bloco') || el.classList.contains('nota-rodape-item')) {
    return true
  }
  if (/^[¹²³⁴⁵⁶⁷⁸⁹¹⁰]\s*(?:Nota:|[-–])/i.test(textoBloco)) return true
  if (/Nota complementar ou explicativa no rodapé\./i.test(textoBloco)) return true
  return false
}

function capitalizarPrimeiraLetra(texto: string): string {
  const limpo = texto.trim()
  if (!limpo) return ''
  return limpo.charAt(0).toLocaleUpperCase('pt-BR') + limpo.slice(1)
}

function limparPrefixoNumericoSecao(texto: string): string {
  return texto.replace(/^\d+(?:\.\d+)*\s*[-–.)]?\s*/u, '').trim()
}

function limparDelimitadoresLatex(expressao: string): string {
  const limpo = expressao.trim()
  if (limpo.startsWith('$$') && limpo.endsWith('$$') && limpo.length > 4) {
    return limpo.slice(2, -2).trim()
  }
  if (limpo.startsWith('$') && limpo.endsWith('$') && limpo.length > 2) {
    return limpo.slice(1, -1).trim()
  }
  return limpo
}

function formatarExpressaoLegivel(expressao: string): string {
  let s = limparDelimitadoresLatex(expressao)
  s = s.replace(/\\left\(/g, '(').replace(/\\right\)/g, ')')
  s = s.replace(/\\left\[/g, '[').replace(/\\right\]/g, ']')
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1) / ($2)')
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
  s = s.replace(/\\sum/g, '∑').replace(/\\prod/g, '∏').replace(/\\int/g, '∫')
  s = s.replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β').replace(/\\gamma/g, 'γ')
  s = s.replace(/\\delta/g, 'δ').replace(/\\epsilon/g, 'ε').replace(/\\varepsilon/g, 'ε')
  s = s.replace(/\\theta/g, 'θ').replace(/\\lambda/g, 'λ').replace(/\\mu/g, 'μ')
  s = s.replace(/\\pi/g, 'π').replace(/\\sigma/g, 'σ').replace(/\\phi/g, 'φ').replace(/\\omega/g, 'ω')
  s = s.replace(/\\leq/g, '≤').replace(/\\geq/g, '≥').replace(/\\neq/g, '≠').replace(/\\approx/g, '≈')
  s = s.replace(/\\times/g, '×').replace(/\\cdot/g, '·').replace(/\\pm/g, '±').replace(/\\infty/g, '∞')
  s = s.replace(/\\rightarrow/g, '→').replace(/\\Rightarrow/g, '⇒').replace(/\\in/g, '∈')
  s = s.replace(/\\text\{([^{}]+)\}/g, '$1').replace(/\\mathrm\{([^{}]+)\}/g, '$1')
  s = s.replace(/[\{\}]/g, '')
  return s.replace(/\s+/g, ' ').trim()
}

function renderizarLatexSeguro(expressao: string): string {
  const limpo = limparDelimitadoresLatex(expressao)
  if (!limpo) return ''
  try {
    return katex.renderToString(limpo, {
      throwOnError: false,
      displayMode: true,
      strict: false,
    })
  } catch {
    return formatarExpressaoLegivel(limpo)
  }
}

const FONTES_MDT = [
  { rotulo: 'Liberation Serif', valorCss: '"Liberation Serif", serif' },
  { rotulo: 'Times New Roman', valorCss: '"Times New Roman", Times, serif' },
  { rotulo: 'Arial', valorCss: 'Arial, sans-serif' },
  { rotulo: 'Liberation Sans', valorCss: '"Liberation Sans", sans-serif' },
  { rotulo: 'Helvetica', valorCss: 'Helvetica, Arial, sans-serif' },
  { rotulo: 'Times', valorCss: 'Times, "Times New Roman", serif' },
]

type TipoTrabalhoUfsm =
  | 'Tese'
  | 'Dissertação'
  | 'Trabalho de Conclusão de Curso'
  | 'Relatório de Estágio'

type OrientacaoPagina = 'retrato' | 'paisagem'

interface ItemComplementarPos {
  titulo: string
  texto: string
}

interface DadosTrabalhoUfsm {
  tipoTrabalho: TipoTrabalhoUfsm
  autor: string
  titulo: string
  subtitulo: string
  centroEnsino: string
  programaOuCurso: string
  orientador: string
  coorientador: string
  banca1: string
  banca2: string
  dataAprovacao: string
  bolsistaCapes: boolean
  incluirDedicatoria: boolean
  dedicatoriaTexto: string
  incluirAgradecimentos: boolean
  agradecimentosTexto: string
  incluirEpigrafe: boolean
  epigrafeTexto: string
  epigrafeAutoria: string
  incluirListaAbreviaturas: boolean
  abreviaturasTexto: string
  incluirListaSimbolos: boolean
  simbolosTexto: string
  incluirListaApendices: boolean
  listaApendicesTexto: string
  incluirListaAnexos: boolean
  listaAnexosTexto: string
  incluirErrata: boolean
  errataTexto: string
  incluirLombada: boolean
  lombadaTituloCurto: string
  resumoTexto: string
  palavrasChave: string
  tituloIngles: string
  subtituloIngles: string
  abstractTexto: string
  keywords: string
  referenciasTexto: string
  incluirGlossario: boolean
  glossarioTexto: string
  incluirApendice: boolean
  apendiceTitulo: string
  apendiceTexto: string
  apendicesExtras: ItemComplementarPos[]
  incluirAnexo: boolean
  anexoTitulo: string
  anexoTexto: string
  anexosExtras: ItemComplementarPos[]
  local: string
  ano: string
}

const DADOS_INICIAIS: DadosTrabalhoUfsm = {
  tipoTrabalho: 'Tese',
  autor: '',
  titulo: '',
  subtitulo: '',
  centroEnsino: '',
  programaOuCurso: '',
  orientador: '',
  coorientador: '',
  banca1: '',
  banca2: '',
  dataAprovacao: '[dia] de [mês] de [ano]',
  bolsistaCapes: false,
  incluirDedicatoria: false,
  dedicatoriaTexto: '',
  incluirAgradecimentos: false,
  agradecimentosTexto: '',
  incluirEpigrafe: false,
  epigrafeTexto: '',
  epigrafeAutoria: '',
  incluirListaAbreviaturas: false,
  abreviaturasTexto: '',
  incluirListaSimbolos: false,
  simbolosTexto: '',
  incluirListaApendices: false,
  listaApendicesTexto: '',
  incluirListaAnexos: false,
  listaAnexosTexto: '',
  incluirErrata: false,
  errataTexto: '',
  incluirLombada: false,
  lombadaTituloCurto: '',
  resumoTexto: '',
  palavrasChave: '',
  tituloIngles: '',
  subtituloIngles: '',
  abstractTexto: '',
  keywords: '',
  referenciasTexto: '',
  incluirGlossario: false,
  glossarioTexto: '',
  incluirApendice: false,
  apendiceTitulo: '',
  apendiceTexto: '',
  apendicesExtras: [],
  incluirAnexo: false,
  anexoTitulo: '',
  anexoTexto: '',
  anexosExtras: [],
  local: 'Santa Maria, RS',
  ano: '2026',
}

interface ItemEstrutura {
  id: string
  nivel: number
  texto: string
  pos: number
  folha: number
}

interface ItemListaElemento {
  id: string
  rotulo: string
  titulo: string
  folha: number
}

interface BlocoMedido {
  html: string
  alturaPx: number
  titulosNaPagina: { nivel: number; texto: string; pos: number }[]
  figuras: { rotulo: string; titulo: string }[]
  quadros: { rotulo: string; titulo: string }[]
  tabelas: { rotulo: string; titulo: string }[]
  ehNotaRodape?: boolean
  numeroNota?: number
  ehSecaoPrimaria?: boolean
  ehTituloIlustracao?: boolean
  ehImagemBloco?: boolean
  ehFonteBloco?: boolean
  tabelaDivisivel?: {
    classeTabela: string
    cabecalhoHtml: string
    alturaCabecalhoPx: number
    linhasCorpo: { html: string; alturaPx: number }[]
    tituloBase: string
  }
}

const CONTEUDO_INICIAL = `
  <h1>INTRODUÇÃO</h1>
  <p>Este é o início do seu editor alinhado ao Manual de Dissertações e Teses da UFSM. Escreva seus parágrafos e organize suas seções progressivas.</p>
`

const REFERENCIAS_INICIAL = `
  <p>SOBRENOME, Nome. <strong>Título da obra em negrito</strong>: subtítulo. Local: Editora, 2026.</p>
`

const SobrescritoMdt = Mark.create({
  name: 'sobrescritoMdt',
  parseHTML() {
    return [{ tag: 'sup' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['sup', HTMLAttributes, 0]
  },
})

const ClasseParagrafoMdt = Extension.create({
  name: 'classeParagrafoMdt',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          class: {
            default: null,
            parseHTML: (element) => element.getAttribute('class'),
            renderHTML: (attributes) => {
              if (!attributes.class) return {}
              return { class: attributes.class }
            },
          },
          'data-equacao-latex': {
            default: null,
            parseHTML: (element) => element.getAttribute('data-equacao-latex'),
            renderHTML: (attributes) => {
              if (!attributes['data-equacao-latex']) return {}
              return { 'data-equacao-latex': attributes['data-equacao-latex'] }
            },
          },
        },
      },
    ]
  },
})

const ImagemMdt = TiptapNode.create({
  name: 'imagemMdt',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
    }
  },
  parseHTML() {
    return [{ tag: 'img[src]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['img', { ...HTMLAttributes, class: 'figura-imagem' }]
  },
})

const TabelaMdt = TiptapNode.create({
  name: 'tabelaMdt',
  group: 'block',
  content: 'linhaTabelaMdt+',
  addAttributes() {
    return {
      class: { default: 'tabela-ibge' },
    }
  },
  parseHTML() {
    return [{ tag: 'table' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['table', { class: HTMLAttributes.class || 'tabela-ibge' }, 0]
  },
})

const LinhaTabelaMdt = TiptapNode.create({
  name: 'linhaTabelaMdt',
  content: '(celulaCabecalhoMdt | celulaDadosMdt)+',
  parseHTML() {
    return [{ tag: 'tr' }]
  },
  renderHTML() {
    return ['tr', 0]
  },
})

const CelulaCabecalhoMdt = TiptapNode.create({
  name: 'celulaCabecalhoMdt',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'th' }]
  },
  renderHTML() {
    return ['th', 0]
  },
})

const CelulaDadosMdt = TiptapNode.create({
  name: 'celulaDadosMdt',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'td' }]
  },
  renderHTML() {
    return ['td', 0]
  },
})

function montarNotaApresentacao(dados: DadosTrabalhoUfsm): string {
  const programa = dados.programaOuCurso.trim() || '[NOME DO PROGRAMA OU CURSO]'

  if (dados.tipoTrabalho === 'Tese') {
    return `Tese apresentada ao Programa de Pós-Graduação em ${programa}, da Universidade Federal de Santa Maria (UFSM, RS), como requisito parcial para a obtenção do título de Doutor em ${programa}.`
  }

  if (dados.tipoTrabalho === 'Dissertação') {
    return `Dissertação apresentada ao Programa de Pós-Graduação em ${programa}, da Universidade Federal de Santa Maria (UFSM, RS), como requisito parcial para a obtenção do título de Mestre em ${programa}.`
  }

  if (dados.tipoTrabalho === 'Relatório de Estágio') {
    return `Relatório de Estágio apresentado ao Curso de ${programa}, da Universidade Federal de Santa Maria (UFSM, RS), como requisito parcial para a obtenção de grau acadêmico.`
  }

  return `Trabalho de Conclusão de Curso apresentado ao Curso de ${programa}, da Universidade Federal de Santa Maria (UFSM, RS), como requisito parcial para a obtenção de grau acadêmico.`
}

function formatarAutorFicha(nomeCompleto: string): string {
  const limpo = nomeCompleto.trim()
  if (!limpo) return 'Sobrenome, Nome do autor'
  const partes = limpo.split(/\s+/)
  if (partes.length === 1) return limpo
  const ultimo = partes[partes.length - 1]
  const prenomes = partes.slice(0, -1).join(' ')
  return `${ultimo}, ${prenomes}`
}

function carregarConteudoSalvoSeguro() {
  try {
    const salvoNoNavegador = localStorage.getItem(STORAGE_KEY)
    if (!salvoNoNavegador) return CONTEUDO_INICIAL
    const parsed = JSON.parse(salvoNoNavegador)
    if (parsed && parsed.type === 'doc' && Array.isArray(parsed.content)) {
      const temTipoDesconhecido = parsed.content.some(
        (n: { type?: string }) =>
          n?.type &&
          ![
            'paragraph',
            'heading',
            'blockquote',
            'bulletList',
            'orderedList',
            'listItem',
            'codeBlock',
            'horizontalRule',
            'hardBreak',
            'imagemMdt',
            'tabelaMdt',
          ].includes(n.type),
      )
      if (temTipoDesconhecido) return CONTEUDO_INICIAL
      return parsed
    }
    return CONTEUDO_INICIAL
  } catch {
    return CONTEUDO_INICIAL
  }
}

function carregarReferenciasSalvasSeguro() {
  try {
    const salvo = localStorage.getItem(REF_STORAGE_KEY)
    if (!salvo) return REFERENCIAS_INICIAL
    return JSON.parse(salvo)
  } catch {
    return REFERENCIAS_INICIAL
  }
}

export function App() {
  const [abaLateral, setAbaLateral] = useState<'dados' | 'estrutura'>('dados')
  const [tema, setTema] = useState<'claro' | 'escuro'>(() => {
    try {
      const salvo = localStorage.getItem('editor-mdt-tema')
      if (salvo === 'claro' || salvo === 'escuro') return salvo
    } catch {
      /* localStorage indisponível */
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'
  })
  const [modoVisualizacao, setModoVisualizacao] = useState<'escrever' | 'referencias' | 'folhas'>(
    'escrever',
  )
  const [painelLateralAberto, setPainelLateralAberto] = useState<boolean>(
    () => window.innerWidth >= 1100,
  )

  useEffect(() => {
    document.documentElement.dataset.theme = tema === 'escuro' ? 'dark' : 'light'
    try {
      localStorage.setItem('editor-mdt-tema', tema)
    } catch {
      /* localStorage indisponível */
    }
  }, [tema])
  const [statusSalvo, setStatusSalvo] = useState<string>('Pronto')
  const [estruturaTextual, setEstruturaTextual] = useState<ItemEstrutura[]>([])
  const [listaFiguras, setListaFiguras] = useState<ItemListaElemento[]>([])
  const [listaQuadros, setListaQuadros] = useState<ItemListaElemento[]>([])
  const [listaTabelas, setListaTabelas] = useState<ItemListaElemento[]>([])
  const [paginasTextuais, setPaginasTextuais] = useState<
    { corpo: string[]; rodape: string[] }[]
  >([{ corpo: [], rodape: [] }])
  const [paginasReferencias, setPaginasReferencias] = useState<string[][]>([[]])
  const [modalTabelaAberto, setModalTabelaAberto] = useState<boolean>(false)
  const [tabelaTituloInput, setTabelaTituloInput] = useState<string>('Dados do estudo')
  const [tabelaFonteInput, setTabelaFonteInput] = useState<string>(
    'Fonte: Elaborado pelo autor (2026).',
  )
  const [tabelaLinhasInput, setTabelaLinhasInput] = useState<number>(3)
  const [tabelaColunasInput, setTabelaColunasInput] = useState<number>(3)
  const [modalEquacaoAberto, setModalEquacaoAberto] = useState<boolean>(false)
  const [equacaoExpressaoInput, setEquacaoExpressaoInput] = useState<string>(
    'Y = \\beta_0 + \\beta_1 X_1 + \\varepsilon',
  )
  const [equacaoFonteInput, setEquacaoFonteInput] = useState<string>('')
  const [orientacaoPorFolha, setOrientacaoPorFolha] = useState<Record<number, OrientacaoPagina>>(
    () => {
      const salvo = localStorage.getItem(ORIENTACAO_STORAGE_KEY)
      if (!salvo) return {}
      try {
        return JSON.parse(salvo)
      } catch {
        return {}
      }
    },
  )
  const [fonteAtual, setFonteAtual] = useState<string>(FONTES_MDT[0].valorCss)
  const [dadosTrabalho, setDadosTrabalho] = useState<DadosTrabalhoUfsm>(() => {
    const salvo = localStorage.getItem(META_STORAGE_KEY)
    if (!salvo) return DADOS_INICIAIS
    try {
      const parsed = JSON.parse(salvo)
      return {
        ...DADOS_INICIAIS,
        ...parsed,
        apendicesExtras: Array.isArray(parsed.apendicesExtras) ? parsed.apendicesExtras : [],
        anexosExtras: Array.isArray(parsed.anexosExtras) ? parsed.anexosExtras : [],
      }
    } catch {
      return DADOS_INICIAIS
    }
  })

  const inputArquivoRef = useRef<HTMLInputElement | null>(null)
  const inputImagemRef = useRef<HTMLInputElement | null>(null)

  const exigeFichaCatalografica =
    dadosTrabalho.tipoTrabalho === 'Tese' || dadosTrabalho.tipoTrabalho === 'Dissertação'

  const mostrarListaFiguras = listaFiguras.length > 0
  const mostrarListaQuadros = listaQuadros.length > 0
  const mostrarListaTabelas = listaTabelas.length > 0

  let contadorFolhaPre = 0
  const folhaRostoNum = ++contadorFolhaPre
  const folhaFichaNum = exigeFichaCatalografica ? ++contadorFolhaPre : null
  const folhaAprovacaoNum = ++contadorFolhaPre
  const folhaErrataNum = dadosTrabalho.incluirErrata ? ++contadorFolhaPre : null
  const folhaDedicatoriaNum = dadosTrabalho.incluirDedicatoria ? ++contadorFolhaPre : null
  const folhaAgradecimentosNum = dadosTrabalho.incluirAgradecimentos ? ++contadorFolhaPre : null
  const folhaEpigrafeNum = dadosTrabalho.incluirEpigrafe ? ++contadorFolhaPre : null
  const folhaListaAbreviaturasNum = dadosTrabalho.incluirListaAbreviaturas
    ? ++contadorFolhaPre
    : null
  const folhaListaSimbolosNum = dadosTrabalho.incluirListaSimbolos ? ++contadorFolhaPre : null
  const folhaResumoNum = ++contadorFolhaPre
  const folhaAbstractNum = ++contadorFolhaPre
  const folhaListaFigurasNum = mostrarListaFiguras ? ++contadorFolhaPre : null
  const folhaListaQuadrosNum = mostrarListaQuadros ? ++contadorFolhaPre : null
  const folhaListaTabelasNum = mostrarListaTabelas ? ++contadorFolhaPre : null
  const folhaListaApendicesNum = dadosTrabalho.incluirListaApendices ? ++contadorFolhaPre : null
  const folhaListaAnexosNum = dadosTrabalho.incluirListaAnexos ? ++contadorFolhaPre : null
  const folhaSumarioNum = ++contadorFolhaPre

  const folhasPreTextuaisContadas = contadorFolhaPre

  const todosApendices = dadosTrabalho.incluirApendice
    ? [
        {
          letra: 'A',
          elementId: 'folha-apendice-0',
          tituloFormatado: dadosTrabalho.apendiceTitulo.trim()
            ? `APÊNDICE A - ${dadosTrabalho.apendiceTitulo.trim().toUpperCase()}`
            : 'APÊNDICE A - TÍTULO DO APÊNDICE',
          paragrafos: dadosTrabalho.apendiceTexto
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean),
        },
        ...dadosTrabalho.apendicesExtras.map((item, idx) => {
          const letra = indiceParaLetra(idx + 1)
          return {
            letra,
            elementId: `folha-apendice-${idx + 1}`,
            tituloFormatado: item.titulo.trim()
              ? `APÊNDICE ${letra} - ${item.titulo.trim().toUpperCase()}`
              : `APÊNDICE ${letra} - TÍTULO DO APÊNDICE`,
            paragrafos: item.texto
              .split(/\n+/)
              .map((p) => p.trim())
              .filter(Boolean),
          }
        }),
      ]
    : []

  const todosAnexos = dadosTrabalho.incluirAnexo
    ? [
        {
          letra: 'A',
          elementId: 'folha-anexo-0',
          tituloFormatado: dadosTrabalho.anexoTitulo.trim()
            ? `ANEXO A - ${dadosTrabalho.anexoTitulo.trim().toUpperCase()}`
            : 'ANEXO A - TÍTULO DO ANEXO',
          paragrafos: dadosTrabalho.anexoTexto
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean),
        },
        ...dadosTrabalho.anexosExtras.map((item, idx) => {
          const letra = indiceParaLetra(idx + 1)
          return {
            letra,
            elementId: `folha-anexo-${idx + 1}`,
            tituloFormatado: item.titulo.trim()
              ? `ANEXO ${letra} - ${item.titulo.trim().toUpperCase()}`
              : `ANEXO ${letra} - TÍTULO DO ANEXO`,
            paragrafos: item.texto
              .split(/\n+/)
              .map((p) => p.trim())
              .filter(Boolean),
          }
        }),
      ]
    : []

  const qtdFolhasReferencias = Math.max(1, paginasReferencias.length)
  let folhaPosAtual = folhasPreTextuaisContadas + paginasTextuais.length
  const folhaReferenciasInicialNum = folhaPosAtual + 1
  folhaPosAtual += qtdFolhasReferencias
  const folhaGlossarioNum = dadosTrabalho.incluirGlossario ? ++folhaPosAtual : null

  const apendicesComFolha = todosApendices.map((ap) => ({
    ...ap,
    folha: ++folhaPosAtual,
  }))

  const anexosComFolha = todosAnexos.map((ax) => ({
    ...ax,
    folha: ++folhaPosAtual,
  }))

  const totalFolhasDocumento = folhaPosAtual

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      FontFamily,
      ClasseParagrafoMdt,
      SobrescritoMdt,
      ImagemMdt,
      TabelaMdt,
      LinhaTabelaMdt,
      CelulaCabecalhoMdt,
      CelulaDadosMdt,
    ],
    content: carregarConteudoSalvoSeguro(),
  })

  const editorReferencias = useEditor({
    extensions: [StarterKit, TextStyle, FontFamily],
    content: carregarReferenciasSalvasSeguro(),
  })

  useEffect(() => {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(dadosTrabalho))
  }, [dadosTrabalho])

  useEffect(() => {
    localStorage.setItem(ORIENTACAO_STORAGE_KEY, JSON.stringify(orientacaoPorFolha))
  }, [orientacaoPorFolha])

  const alternarOrientacaoFolha = (numeroFolhaReal: number) => {
    setOrientacaoPorFolha((anterior) => {
      const atual = anterior[numeroFolhaReal] || 'retrato'
      return {
        ...anterior,
        [numeroFolhaReal]: atual === 'retrato' ? 'paisagem' : 'retrato',
      }
    })
  }

  const [biblioteca, setBiblioteca] = useState<MetaDocumento[]>([])
  const [abertos, setAbertos] = useState<string[]>([])
  const [docAtivoId, setDocAtivoId] = useState<string | null>(null)
  const [menuArquivosAberto, setMenuArquivosAberto] = useState<boolean>(false)
  const bibliotecaIniciada = useRef<boolean>(false)

  const capturarDocumentoAtual = (id: string): DocumentoSalvo => ({
    id,
    nome: dadosTrabalho.titulo.trim() || 'Sem título',
    atualizadoEm: new Date().toISOString(),
    fontePadrao: fonteAtual,
    dadosTrabalho,
    orientacaoPorFolha,
    conteudo: editor ? editor.getJSON() : null,
    referencias: editorReferencias ? editorReferencias.getJSON() : null,
  })

  const atualizarListaBiblioteca = async () => {
    setBiblioteca(await listarMetadados())
  }

  const persistirDocumentoAtivo = async () => {
    if (!docAtivoId || !editor) return
    await salvarDocumento(capturarDocumentoAtual(docAtivoId))
    await atualizarListaBiblioteca()
  }

  const carregarDocumentoNoEditor = (doc: DocumentoSalvo) => {
    if (!editor) return
    const dados = {
      ...DADOS_INICIAIS,
      ...doc.dadosTrabalho,
      apendicesExtras: Array.isArray(doc.dadosTrabalho?.apendicesExtras)
        ? doc.dadosTrabalho.apendicesExtras
        : [],
      anexosExtras: Array.isArray(doc.dadosTrabalho?.anexosExtras)
        ? doc.dadosTrabalho.anexosExtras
        : [],
    }
    const orientacoes = doc.orientacaoPorFolha || {}
    setDadosTrabalho(dados)
    setOrientacaoPorFolha(orientacoes)
    setFonteAtual(doc.fontePadrao || FONTES_MDT[0].valorCss)
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(dados))
    localStorage.setItem(ORIENTACAO_STORAGE_KEY, JSON.stringify(orientacoes))
    editor.commands.setContent(doc.conteudo ?? CONTEUDO_INICIAL)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(editor.getJSON()))
    if (editorReferencias) {
      editorReferencias.commands.setContent(doc.referencias ?? REFERENCIAS_INICIAL)
      localStorage.setItem(REF_STORAGE_KEY, JSON.stringify(editorReferencias.getJSON()))
    }
    requestAnimationFrame(() => {
      recalcularPaginas()
      recalcularPaginasReferencias()
    })
  }

  const ativarDocumento = async (id: string) => {
    const doc = await lerDocumento(id)
    if (!doc) return
    carregarDocumentoNoEditor(doc)
    setDocAtivoId(id)
    setAbertos((a) => (a.includes(id) ? a : [...a, id]))
  }

  const abrirOuAlternarDocumento = async (id: string) => {
    setMenuArquivosAberto(false)
    if (id === docAtivoId) return
    await persistirDocumentoAtivo()
    await ativarDocumento(id)
  }

  const criarNovoDocumento = async () => {
    if (!editor) return
    await persistirDocumentoAtivo()
    const id = novoIdDocumento()
    const doc: DocumentoSalvo = {
      id,
      nome: 'Novo documento',
      atualizadoEm: new Date().toISOString(),
      fontePadrao: fonteAtual,
      dadosTrabalho: DADOS_INICIAIS,
      orientacaoPorFolha: {},
      conteudo: null,
      referencias: null,
    }
    await salvarDocumento(doc)
    carregarDocumentoNoEditor(doc)
    setDocAtivoId(id)
    setAbertos((a) => [...a, id])
    await atualizarListaBiblioteca()
    setMenuArquivosAberto(false)
  }

  const fecharDocumento = async (id: string) => {
    if (id !== docAtivoId) {
      setAbertos((a) => a.filter((x) => x !== id))
      return
    }
    await persistirDocumentoAtivo()
    const restantes = abertos.filter((x) => x !== id)
    setAbertos(restantes)
    if (restantes.length > 0) await ativarDocumento(restantes[restantes.length - 1])
    else await criarNovoDocumento()
  }

  const excluirDocumentoDaBiblioteca = async (id: string) => {
    const meta = biblioteca.find((m) => m.id === id)
    const confirmado = window.confirm(
      `Excluir "${meta?.nome ?? 'documento'}" definitivamente? Esta ação não pode ser desfeita.`,
    )
    if (!confirmado) return
    if (id === docAtivoId) {
      const outros = abertos.filter((x) => x !== id)
      setAbertos(outros)
      if (outros.length > 0) await ativarDocumento(outros[outros.length - 1])
      else await criarNovoDocumento()
    } else {
      setAbertos((a) => a.filter((x) => x !== id))
    }
    await excluirDocumento(id)
    await atualizarListaBiblioteca()
  }

  useEffect(() => {
    if (!editor || !editorReferencias || bibliotecaIniciada.current) return
    bibliotecaIniciada.current = true
    void (async () => {
      const metas = await listarMetadados()
      const estado = lerEstadoAbas()
      const existentes = new Set(metas.map((m) => m.id))
      if (estado.ativo && existentes.has(estado.ativo)) {
        const ativo = estado.ativo
        setBiblioteca(metas)
        setAbertos(Array.from(new Set([...estado.abertos.filter((i) => existentes.has(i)), ativo])))
        setDocAtivoId(ativo)
        return
      }
      const id = novoIdDocumento()
      await salvarDocumento(capturarDocumentoAtual(id))
      setBiblioteca(await listarMetadados())
      setAbertos([id])
      setDocAtivoId(id)
    })()
  }, [editor, editorReferencias])

  useEffect(() => {
    if (!docAtivoId) return
    salvarEstadoAbas({ abertos, ativo: docAtivoId })
  }, [abertos, docAtivoId])

  useEffect(() => {
    if (!docAtivoId || !editor) return
    const t = window.setTimeout(() => {
      void persistirDocumentoAtivo()
    }, 1500)
    return () => window.clearTimeout(t)
  }, [docAtivoId, editor, dadosTrabalho, orientacaoPorFolha, fonteAtual, paginasTextuais, paginasReferencias])

  const inserirReferenciaCurta = () => {
    if (!editor) return
    editor.chain().focus().insertContent('(AUTOR, 2026)').run()
  }

  const inserirSupressaoCitacao = () => {
    if (!editor) return
    editor.chain().focus().insertContent('[...]').run()
  }

  const aplicarGrifoCitacao = (rotuloGrifo: '[grifo nosso]' | '[grifo do autor]') => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    if (empty) {
      editor.chain().focus().insertContent(rotuloGrifo).run()
      return
    }
    editor
      .chain()
      .focus()
      .setMark('bold')
      .setTextSelection(to)
      .insertContent(` ${rotuloGrifo}`)
      .run()
    void from
  }

  const confirmarInsercaoEquacao = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editor) return

    const bruta = equacaoExpressaoInput.trim() || 'x + y = z'
    const legivel = formatarExpressaoLegivel(bruta)
    const fonteLimpa = equacaoFonteInput.trim()

    const itens: Record<string, any>[] = [
      {
        type: 'paragraph',
        attrs: {
          class: 'mdt-equacao',
          'data-equacao-latex': bruta,
        },
        content: [{ type: 'text', text: legivel }],
      },
    ]

    if (fonteLimpa) {
      itens.push({
        type: 'paragraph',
        content: [{ type: 'text', text: fonteLimpa }],
      })
    }

    itens.push({ type: 'paragraph' })

    editor.chain().focus().insertContent(itens).run()
    setModalEquacaoAberto(false)
  }

  const inserirNotaRodape = () => {
    if (!editor) return

    const notasExistentes = Array.from(editor.view.dom.querySelectorAll('p')).filter((p) =>
      ehBlocoNotaRodape(p, (p.textContent || '').trim()),
    ).length
    const proximoNumero = notasExistentes + 1
    const simbolo = formatarSobrescrito(proximoNumero)
    const textoNota = `${simbolo} Nota: nota complementar ou explicativa no rodapé.`

    const { state } = editor
    const { $from } = state.selection
    let posAposParagrafoAtual = state.doc.content.size

    if ($from.depth >= 1) {
      posAposParagrafoAtual = $from.after(1)
    }

    editor
      .chain()
      .focus()
      .insertContent({
        type: 'text',
        text: simbolo,
        marks: [{ type: 'sobrescritoMdt' }],
      })
      .insertContentAt(posAposParagrafoAtual, [
        {
          type: 'paragraph',
          attrs: { class: 'nota-rodape-item' },
          content: [{ type: 'text', text: textoNota }],
        },
      ])
      .run()

    requestAnimationFrame(() => {
      recalcularPaginas()
    })
  }

  const inserirFiguraComArquivo = (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0]
    if (!arquivo || !editor) return

    const leitor = new FileReader()
    leitor.onload = () => {
      if (typeof leitor.result !== 'string') return
      const num = listaFiguras.length + 1
      const nomeSemExtensao = arquivo.name.replace(/\.[^.]+$/, '')
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'paragraph',
            content: [{ type: 'text', text: `Figura ${num} - ${nomeSemExtensao}` }],
          },
          {
            type: 'imagemMdt',
            attrs: {
              src: leitor.result,
              alt: nomeSemExtensao,
              title: nomeSemExtensao,
            },
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Fonte: Elaborado pelo autor (2026).' }],
          },
          { type: 'paragraph' },
        ])
        .run()
    }
    leitor.readAsDataURL(arquivo)
    evento.target.value = ''
  }

  const confirmarInsercaoTabela = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editor) return

    const num = listaTabelas.length + 1
    const tituloLimpo = tabelaTituloInput.trim() || 'Dados numéricos do estudo'
    const fonteLimpa = tabelaFonteInput.trim() || 'Fonte: Elaborado pelo autor (2026).'
    const qtdLinhas = Math.max(1, Math.min(30, Number(tabelaLinhasInput) || 3))
    const qtdColunas = Math.max(1, Math.min(10, Number(tabelaColunasInput) || 3))

    const linhaCabecalho = {
      type: 'linhaTabelaMdt',
      content: Array.from({ length: qtdColunas }, (_, cIdx) => ({
        type: 'celulaCabecalhoMdt',
        content: [
          {
            type: 'text',
            text: cIdx === 0 ? 'Variável / Categoria' : `Indicador ${cIdx}`,
          },
        ],
      })),
    }

    const linhasDados = Array.from({ length: qtdLinhas }, (_, rIdx) => ({
      type: 'linhaTabelaMdt',
      content: Array.from({ length: qtdColunas }, (_, cIdx) => ({
        type: 'celulaDadosMdt',
        content: [
          {
            type: 'text',
            text: cIdx === 0 ? `Item ${rIdx + 1}` : `${(rIdx + 1) * 10 + cIdx}`,
          },
        ],
      })),
    }))

    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'paragraph',
          content: [{ type: 'text', text: `Tabela ${num} - ${tituloLimpo}` }],
        },
        {
          type: 'tabelaMdt',
          attrs: { class: 'tabela-ibge' },
          content: [linhaCabecalho, ...linhasDados],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: fonteLimpa }],
        },
        { type: 'paragraph' },
      ])
      .run()

    setModalTabelaAberto(false)
  }

  const ajustarTabelaAtiva = (
    acao: 'add-row' | 'del-row' | 'add-col' | 'del-col',
  ) => {
    if (!editor) return

    const { selection } = editor.state
    const domNode = editor.view.domAtPos(selection.from).node as HTMLElement
    const elementoAtual =
      domNode.nodeType === Node.ELEMENT_NODE ? domNode : domNode.parentElement
    const tabelaDom = elementoAtual?.closest('table') as HTMLTableElement | null

    if (!tabelaDom) {
      setStatusSalvo('Clique dentro de uma tabela para adicionar ou remover linha/coluna')
      return
    }

    const linhas = Array.from(tabelaDom.querySelectorAll('tr'))
    if (linhas.length === 0) return

    const primeiraLinha = linhas[0]
    const numColunasAtual = primeiraLinha.children.length

    if (acao === 'add-row') {
      const novaLinha = document.createElement('tr')
      for (let c = 0; c < numColunasAtual; c++) {
        const td = document.createElement('td')
        td.textContent = c === 0 ? `Novo item ${linhas.length}` : '0'
        novaLinha.appendChild(td)
      }
      primeiraLinha.parentElement?.appendChild(novaLinha)
    } else if (acao === 'del-row') {
      if (linhas.length > 2) {
        const ultimaLinha = linhas[linhas.length - 1]
        ultimaLinha.parentElement?.removeChild(ultimaLinha)
      }
    } else if (acao === 'add-col') {
      if (numColunasAtual < 10) {
        linhas.forEach((tr, idx) => {
          if (idx === 0) {
            const th = document.createElement('th')
            th.textContent = `Coluna ${numColunasAtual + 1}`
            tr.appendChild(th)
          } else {
            const td = document.createElement('td')
            td.textContent = '0'
            tr.appendChild(td)
          }
        })
      }
    } else if (acao === 'del-col') {
      if (numColunasAtual > 1) {
        linhas.forEach((tr) => {
          if (tr.lastElementChild) {
            tr.removeChild(tr.lastElementChild)
          }
        })
      }
    }

    editor.commands.setContent(editor.view.dom.innerHTML)
    setStatusSalvo('Estrutura da tabela atualizada')
  }

  const inserirBlocoMdt = (tipo: 'figura' | 'quadro' | 'tabela') => {
    if (!editor) return

    if (tipo === 'figura') {
      inputImagemRef.current?.click()
      return
    }

    if (tipo === 'quadro') {
      const num = listaQuadros.length + 1
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'paragraph',
            content: [{ type: 'text', text: `Quadro ${num} - Título do quadro` }],
          },
          {
            type: 'tabelaMdt',
            attrs: { class: 'quadro-tabela' },
            content: [
              {
                type: 'linhaTabelaMdt',
                content: [
                  { type: 'celulaCabecalhoMdt', content: [{ type: 'text', text: 'Categoria' }] },
                  { type: 'celulaCabecalhoMdt', content: [{ type: 'text', text: 'Descrição' }] },
                ],
              },
              {
                type: 'linhaTabelaMdt',
                content: [
                  { type: 'celulaDadosMdt', content: [{ type: 'text', text: 'Item 1' }] },
                  {
                    type: 'celulaDadosMdt',
                    content: [{ type: 'text', text: 'Conteúdo textual do quadro' }],
                  },
                ],
              },
            ],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Fonte: Elaborado pelo autor (2026).' }],
          },
          { type: 'paragraph' },
        ])
        .run()
      return
    }

    setTabelaTituloInput('Dados numéricos do estudo')
    setTabelaFonteInput('Fonte: Elaborado pelo autor (2026).')
    setTabelaLinhasInput(3)
    setTabelaColunasInput(3)
    setModalTabelaAberto(true)
  }

  const recalcularPaginas = () => {
    if (!editor) return

    const filhosDom = Array.from(editor.view.dom.children) as HTMLElement[]
    let posAtual = 1
    let sec1 = 0
    let sec2 = 0
    let sec3 = 0
    let sec4 = 0
    let contadorEquacao = 0
    let contadorNota = 0
    let ultimoTituloQuadroOuTabela = ''

    const blocosMedidos: BlocoMedido[] = filhosDom.map((el) => {
      const estilos = window.getComputedStyle(el)
      const margemVertical =
        (parseFloat(estilos.marginTop) || 0) + (parseFloat(estilos.marginBottom) || 0)
      let alturaReal = el.getBoundingClientRect().height + margemVertical

      const imgInterna =
        el.tagName === 'IMG'
          ? (el as HTMLImageElement)
          : (el.querySelector('img.figura-imagem, img:not(.ProseMirror-separator)') as HTMLImageElement | null)

      if (imgInterna) {
        const alturaRenderizada = imgInterna.getBoundingClientRect().height
        if (alturaRenderizada > 40) {
          alturaReal = Math.max(alturaReal, alturaRenderizada + 16)
        } else if (imgInterna.naturalWidth > 0 && imgInterna.naturalHeight > 0) {
          const larguraMaxPx = 560
          const escala = Math.min(1, larguraMaxPx / imgInterna.naturalWidth)
          const alturaEstimadaImg = Math.min(520, Math.round(imgInterna.naturalHeight * escala))
          alturaReal = Math.max(alturaReal, alturaEstimadaImg + 16)
        } else {
          alturaReal = Math.max(alturaReal, 280)
        }
      }

      const textoBloco = (el.textContent || '').trim()
      const titulosNaPagina: { nivel: number; texto: string; pos: number }[] = []
      const figuras: { rotulo: string; titulo: string }[] = []
      const quadros: { rotulo: string; titulo: string }[] = []
      const tabelas: { rotulo: string; titulo: string }[] = []
      let ehNotaRodape = false
      let numeroNota: number | undefined = undefined
      let ehSecaoPrimaria = false
      let ehTituloIlustracao = false
      let ehImagemBloco = Boolean(imgInterna)
      let ehFonteBloco = false
      let tabelaDivisivel: BlocoMedido['tabelaDivisivel'] = undefined

      let htmlFinal = el.outerHTML

      if (el.tagName === 'H1' || el.tagName === 'H2' || el.tagName === 'H3' || el.tagName === 'H4') {
        const nivel =
          el.tagName === 'H1' ? 1 : el.tagName === 'H2' ? 2 : el.tagName === 'H3' ? 3 : 4
        const tituloLimpo = limparPrefixoNumericoSecao(textoBloco) || 'Título da seção'

        let numeracao = ''
        if (nivel === 1) {
          ehSecaoPrimaria = true
          sec1 += 1
          sec2 = 0
          sec3 = 0
          sec4 = 0
          numeracao = `${sec1}`
        } else if (nivel === 2) {
          if (sec1 === 0) sec1 = 1
          sec2 += 1
          sec3 = 0
          sec4 = 0
          numeracao = `${sec1}.${sec2}`
        } else if (nivel === 3) {
          if (sec1 === 0) sec1 = 1
          if (sec2 === 0) sec2 = 1
          sec3 += 1
          sec4 = 0
          numeracao = `${sec1}.${sec2}.${sec3}`
        } else {
          if (sec1 === 0) sec1 = 1
          if (sec2 === 0) sec2 = 1
          if (sec3 === 0) sec3 = 1
          sec4 += 1
          numeracao = `${sec1}.${sec2}.${sec3}.${sec4}`
        }

        const textoFormatado =
          nivel === 4 ? capitalizarPrimeiraLetra(tituloLimpo) : tituloLimpo
        const tituloNumerado = `${numeracao} ${textoFormatado}`.trim()

        htmlFinal = `<h${nivel}>${tituloNumerado}</h${nivel}>`
        titulosNaPagina.push({
          nivel,
          texto: tituloNumerado,
          pos: posAtual,
        })
      } else if (el.classList.contains('mdt-equacao')) {
        contadorEquacao += 1
        const latexAttr = el.getAttribute('data-equacao-latex') || textoBloco
        const htmlKatex = renderizarLatexSeguro(latexAttr)
        htmlFinal = `<div class="mdt-equacao-bloco" style="display: flex; align-items: center; justify-content: space-between; text-indent: 0; text-align: center; margin: 14pt 0;"><span style="width: 3.5em;"></span><div style="flex: 1; text-align: center; overflow-x: auto;">${htmlKatex}</div><span style="width: 3.5em; text-align: right; font-size: 12pt;">(${contadorEquacao})</span></div>`
      } else if (ehBlocoNotaRodape(el, textoBloco)) {
        ehNotaRodape = true
        contadorNota += 1
        numeroNota = contadorNota
        const simboloAtual = formatarSobrescrito(contadorNota)
        const corpoSemSimbolo = textoBloco.replace(/^[¹²³⁴⁵⁶⁷⁸⁹¹⁰]\s*/u, '').trim()
        const textoPadronizado = corpoSemSimbolo
          ? `${simboloAtual} ${corpoSemSimbolo}`
          : `${simboloAtual} Nota: nota complementar ou explicativa no rodapé.`
        htmlFinal = `<p class="nota-rodape-bloco">${textoPadronizado}</p>`
      } else if (
        /^FIGURA\s+\d+/i.test(textoBloco) ||
        /^QUADRO\s+\d+/i.test(textoBloco) ||
        /^TABELA\s+\d+/i.test(textoBloco)
      ) {
        ehTituloIlustracao = true
        htmlFinal = `<p class="bloco-mdt-titulo">${textoBloco}</p>`
        if (/^(QUADRO|TABELA)\s+\d+/i.test(textoBloco)) {
          ultimoTituloQuadroOuTabela = textoBloco
        }
      } else if (/^Fonte:/i.test(textoBloco)) {
        ehFonteBloco = true
        htmlFinal = `<p class="bloco-mdt-fonte">${textoBloco}</p>`
      } else if (el.tagName === 'TABLE') {
        const linhasTr = Array.from(el.querySelectorAll('tr')) as HTMLTableRowElement[]
        if (linhasTr.length > 1) {
          const cabecalhoTr = linhasTr[0]
          const linhasCorpoTr = linhasTr.slice(1)
          const alturaCab = Math.max(cabecalhoTr.getBoundingClientRect().height, 26)
          tabelaDivisivel = {
            classeTabela: el.className || 'tabela-ibge',
            cabecalhoHtml: cabecalhoTr.outerHTML,
            alturaCabecalhoPx: alturaCab,
            linhasCorpo: linhasCorpoTr.map((tr) => ({
              html: tr.outerHTML,
              alturaPx: Math.max(tr.getBoundingClientRect().height, 24),
            })),
            tituloBase: ultimoTituloQuadroOuTabela,
          }
        }
      }

      if (/^FIGURA\s+\d+/i.test(textoBloco)) {
        const match = textoBloco.match(/^(FIGURA\s+\d+)\s*[-–]?\s*(.*)$/i)
        figuras.push({
          rotulo: match ? match[1].toUpperCase() : 'FIGURA',
          titulo: match && match[2] ? match[2].trim() : textoBloco,
        })
      } else if (/^QUADRO\s+\d+/i.test(textoBloco)) {
        const match = textoBloco.match(/^(QUADRO\s+\d+)\s*[-–]?\s*(.*)$/i)
        quadros.push({
          rotulo: match ? match[1].toUpperCase() : 'QUADRO',
          titulo: match && match[2] ? match[2].trim() : textoBloco,
        })
      } else if (/^TABELA\s+\d+/i.test(textoBloco)) {
        const match = textoBloco.match(/^(TABELA\s+\d+)\s*[-–]?\s*(.*)$/i)
        tabelas.push({
          rotulo: match ? match[1].toUpperCase() : 'TABELA',
          titulo: match && match[2] ? match[2].trim() : textoBloco,
        })
      }

      const tamanhoNoDocumento = Math.max(textoBloco.length + 1, 1)
      posAtual += tamanhoNoDocumento

      return {
        html: htmlFinal,
        alturaPx: Math.max(alturaReal, 24),
        titulosNaPagina,
        figuras,
        quadros,
        tabelas,
        ehNotaRodape,
        numeroNota,
        ehSecaoPrimaria,
        ehTituloIlustracao,
        ehImagemBloco,
        ehFonteBloco,
        tabelaDivisivel,
      }
    })

    let indiceChamada = 0
    for (const bloco of blocosMedidos) {
      if (bloco.ehNotaRodape) continue
      if (bloco.html.includes('<sup>')) {
        bloco.html = bloco.html.replace(/<sup>([^<]*)<\/sup>/g, (match, conteudoSup) => {
          const limpoSup = String(conteudoSup || '').trim()
          const ehChamadaDeNota =
            /^[¹²³⁴⁵⁶⁷⁸⁹¹⁰]$/.test(limpoSup) || /^\(\d+\)$/.test(limpoSup)
          if (!ehChamadaDeNota) return match
          indiceChamada += 1
          return `<sup>${formatarSobrescrito(indiceChamada)}</sup>`
        })
      }
    }

    const notasPorNumero = new Map<number, string>()
    for (const bloco of blocosMedidos) {
      if (bloco.ehNotaRodape && bloco.numeroNota !== undefined) {
        notasPorNumero.set(bloco.numeroNota, bloco.html)
      }
    }

    const paginasAgrupadas: {
      corpo: string[]
      rodape: string[]
      titulos: { nivel: number; texto: string; pos: number }[]
      figuras: { rotulo: string; titulo: string }[]
      quadros: { rotulo: string; titulo: string }[]
      tabelas: { rotulo: string; titulo: string }[]
    }[] = []

    let atualCorpo: string[] = []
    let atualRodape: string[] = []
    let atualTitulos: { nivel: number; texto: string; pos: number }[] = []
    let atualFiguras: { rotulo: string; titulo: string }[] = []
    let atualQuadros: { rotulo: string; titulo: string }[] = []
    let atualTabelas: { rotulo: string; titulo: string }[] = []
    let alturaAcumulada = 0

    const obterLimiteFolhaAtual = () => {
      const folhaEstimada = folhasPreTextuaisContadas + paginasAgrupadas.length + 1
      const orientacaoAtual = orientacaoPorFolha[folhaEstimada] || 'retrato'
      return orientacaoAtual === 'paisagem' ? ALTURA_UTIL_PAISAGEM_PX : ALTURA_UTIL_RETRATO_PX
    }

    const fecharPaginaAtual = () => {
      const corpoCombinado = atualCorpo.join('')
      const matchesSup = Array.from(corpoCombinado.matchAll(/<sup>([^<]*)<\/sup>/g))
      const notasVinculadas: string[] = []

      for (const m of matchesSup) {
        const sim = String(m[1] || '').trim()
        const idxSobrescrito = SOBRESCRITOS.indexOf(sim)
        const numNota = idxSobrescrito >= 0 ? idxSobrescrito + 1 : Number(sim.replace(/[()]/g, ''))
        const htmlNota = notasPorNumero.get(numNota)
        if (htmlNota && !notasVinculadas.includes(htmlNota)) {
          notasVinculadas.push(htmlNota)
        }
      }

      paginasAgrupadas.push({
        corpo: atualCorpo,
        rodape: notasVinculadas.length > 0 ? notasVinculadas : atualRodape,
        titulos: atualTitulos,
        figuras: atualFiguras,
        quadros: atualQuadros,
        tabelas: atualTabelas,
      })
      atualCorpo = []
      atualRodape = []
      atualTitulos = []
      atualFiguras = []
      atualQuadros = []
      atualTabelas = []
      alturaAcumulada = 0
    }

    for (let idx = 0; idx < blocosMedidos.length; idx++) {
      const bloco = blocosMedidos[idx]
      const limiteAtual = obterLimiteFolhaAtual()

      if (bloco.ehNotaRodape) {
        if (atualCorpo.length > 0) {
          atualRodape.push(bloco.html)
        } else if (paginasAgrupadas.length > 0) {
          paginasAgrupadas[paginasAgrupadas.length - 1].rodape.push(bloco.html)
        } else {
          atualRodape.push(bloco.html)
        }
        continue
      }

      if (bloco.ehSecaoPrimaria && (atualCorpo.length > 0 || atualRodape.length > 0)) {
        fecharPaginaAtual()
      }

      // Mantém Título da Figura + Imagem + Fonte unidos na mesma folha
      if (bloco.ehTituloIlustracao && idx + 1 < blocosMedidos.length && blocosMedidos[idx + 1].ehImagemBloco) {
        const blocoImg = blocosMedidos[idx + 1]
        const temFonteLogoAbaixo =
          idx + 2 < blocosMedidos.length && blocosMedidos[idx + 2].ehFonteBloco
        const blocoFonte = temFonteLogoAbaixo ? blocosMedidos[idx + 2] : null

        const alturaGrupoFigura =
          bloco.alturaPx + blocoImg.alturaPx + (blocoFonte ? blocoFonte.alturaPx : 0)

        if (atualCorpo.length > 0 && alturaAcumulada + alturaGrupoFigura > limiteAtual) {
          fecharPaginaAtual()
        }

        atualCorpo.push(bloco.html, blocoImg.html)
        atualTitulos.push(...bloco.titulosNaPagina, ...blocoImg.titulosNaPagina)
        atualFiguras.push(...bloco.figuras, ...blocoImg.figuras)
        atualQuadros.push(...bloco.quadros, ...blocoImg.quadros)
        atualTabelas.push(...bloco.tabelas, ...blocoImg.tabelas)
        alturaAcumulada += bloco.alturaPx + blocoImg.alturaPx

        if (blocoFonte) {
          atualCorpo.push(blocoFonte.html)
          alturaAcumulada += blocoFonte.alturaPx
          idx += 2
        } else {
          idx += 1
        }
        continue
      }

      // Mantém Imagem + Fonte unidos mesmo se não houver título acima
      if (bloco.ehImagemBloco) {
        const temFonteLogoAbaixo =
          idx + 1 < blocosMedidos.length && blocosMedidos[idx + 1].ehFonteBloco
        const blocoFonte = temFonteLogoAbaixo ? blocosMedidos[idx + 1] : null
        const alturaGrupoImg = bloco.alturaPx + (blocoFonte ? blocoFonte.alturaPx : 0)

        if (atualCorpo.length > 0 && alturaAcumulada + alturaGrupoImg > limiteAtual) {
          fecharPaginaAtual()
        }

        atualCorpo.push(bloco.html)
        atualTitulos.push(...bloco.titulosNaPagina)
        atualFiguras.push(...bloco.figuras)
        atualQuadros.push(...bloco.quadros)
        atualTabelas.push(...bloco.tabelas)
        alturaAcumulada += bloco.alturaPx

        if (blocoFonte) {
          atualCorpo.push(blocoFonte.html)
          alturaAcumulada += blocoFonte.alturaPx
          idx += 1
        }
        continue
      }

      if (
        bloco.tabelaDivisivel &&
        bloco.tabelaDivisivel.linhasCorpo.length >= 2 &&
        alturaAcumulada + bloco.alturaPx > limiteAtual
      ) {
        const { classeTabela, cabecalhoHtml, alturaCabecalhoPx, linhasCorpo, tituloBase } =
          bloco.tabelaDivisivel

        const espacoRestante = limiteAtual - alturaAcumulada
        const alturaMinimaPrimeiraParte = alturaCabecalhoPx + linhasCorpo[0].alturaPx + 28

        if (espacoRestante < alturaMinimaPrimeiraParte && atualCorpo.length > 0) {
          const ultimoHtml = atualCorpo[atualCorpo.length - 1]
          let tituloMovido: string | null = null
          if (ultimoHtml && ultimoHtml.includes('bloco-mdt-titulo')) {
            tituloMovido = atualCorpo.pop() || null
            if (atualQuadros.length > 0 && /^QUADRO/i.test(tituloBase)) atualQuadros.pop()
            if (atualTabelas.length > 0 && /^TABELA/i.test(tituloBase)) atualTabelas.pop()
          }

          fecharPaginaAtual()

          if (tituloMovido) {
            atualCorpo.push(tituloMovido)
            alturaAcumulada += 26
            if (/^QUADRO\s+\d+/i.test(tituloBase)) {
              const m = tituloBase.match(/^(QUADRO\s+\d+)\s*[-–]?\s*(.*)$/i)
              atualQuadros.push({
                rotulo: m ? m[1].toUpperCase() : 'QUADRO',
                titulo: m && m[2] ? m[2].trim() : tituloBase,
              })
            } else if (/^TABELA\s+\d+/i.test(tituloBase)) {
              const m = tituloBase.match(/^(TABELA\s+\d+)\s*[-–]?\s*(.*)$/i)
              atualTabelas.push({
                rotulo: m ? m[1].toUpperCase() : 'TABELA',
                titulo: m && m[2] ? m[2].trim() : tituloBase,
              })
            }
          }
        }

        let indiceLinha = 0
        let parteNumero = 1

        while (indiceLinha < linhasCorpo.length) {
          const limiteFolhaParte = obterLimiteFolhaAtual()
          let espacoParaLinhas = limiteFolhaParte - alturaAcumulada - alturaCabecalhoPx - 24

          if (parteNumero > 1) {
            const tituloContinuacao = tituloBase
              ? `${tituloBase} (continuação)`
              : 'Continuação'
            atualCorpo.push(`<p class="bloco-mdt-titulo">${tituloContinuacao}</p>`)
            alturaAcumulada += 24
            espacoParaLinhas -= 24
          }

          const linhasDestaParte: string[] = []
          let alturaLinhasParte = 0

          while (indiceLinha < linhasCorpo.length) {
            const linhaAtual = linhasCorpo[indiceLinha]
            if (
              linhasDestaParte.length > 0 &&
              alturaLinhasParte + linhaAtual.alturaPx > espacoParaLinhas
            ) {
              break
            }
            linhasDestaParte.push(linhaAtual.html)
            alturaLinhasParte += linhaAtual.alturaPx
            indiceLinha += 1
          }

          const temMaisPartes = indiceLinha < linhasCorpo.length

          if (!temMaisPartes && parteNumero > 1 && atualCorpo.length > 0) {
            const idxTituloParte = atualCorpo.length - 1
            if (atualCorpo[idxTituloParte].includes('(continuação)')) {
              atualCorpo[idxTituloParte] = atualCorpo[idxTituloParte].replace(
                '(continuação)',
                '(conclusão)',
              )
            }
          }

          const classeParte = temMaisPartes
            ? `${classeTabela} tabela-parte-continua`
            : classeTabela

          atualCorpo.push(
            `<table class="${classeParte}"><tbody>${cabecalhoHtml}${linhasDestaParte.join('')}</tbody></table>`,
          )
          alturaAcumulada += alturaCabecalhoPx + alturaLinhasParte

          if (temMaisPartes) {
            atualCorpo.push(
              `<p class="bloco-mdt-fonte" style="text-align: right;">(continua)</p>`,
            )
            fecharPaginaAtual()
            parteNumero += 1
          }
        }

        continue
      }

      if (atualCorpo.length > 0 && alturaAcumulada + bloco.alturaPx > limiteAtual) {
        fecharPaginaAtual()
      }

      atualCorpo.push(bloco.html)
      atualTitulos.push(...bloco.titulosNaPagina)
      atualFiguras.push(...bloco.figuras)
      atualQuadros.push(...bloco.quadros)
      atualTabelas.push(...bloco.tabelas)
      alturaAcumulada += bloco.alturaPx
    }

    if (atualCorpo.length > 0 || atualRodape.length > 0) {
      fecharPaginaAtual()
    }

    const paginasFinal =
      paginasAgrupadas.length > 0
        ? paginasAgrupadas
        : [{ corpo: [], rodape: [], titulos: [], figuras: [], quadros: [], tabelas: [] }]

    setPaginasTextuais(paginasFinal.map((p) => ({ corpo: p.corpo, rodape: p.rodape })))

    const itensTextuais: ItemEstrutura[] = []
    const figs: ItemListaElemento[] = []
    const quads: ItemListaElemento[] = []
    const tabs: ItemListaElemento[] = []

    paginasFinal.forEach((pag, idx) => {
      const folhaReal = folhasPreTextuaisContadas + idx + 1

      pag.titulos.forEach((t, tIdx) => {
        itensTextuais.push({
          id: `textual-${folhaReal}-${tIdx}`,
          nivel: t.nivel,
          texto: t.texto,
          pos: t.pos,
          folha: folhaReal,
        })
      })

      pag.figuras.forEach((f, fIdx) => {
        figs.push({
          id: `fig-${folhaReal}-${fIdx}`,
          rotulo: `FIGURA ${figs.length + 1}`,
          titulo: f.titulo,
          folha: folhaReal,
        })
      })

      pag.quadros.forEach((q, qIdx) => {
        quads.push({
          id: `quad-${folhaReal}-${qIdx}`,
          rotulo: `QUADRO ${quads.length + 1}`,
          titulo: q.titulo,
          folha: folhaReal,
        })
      })

      pag.tabelas.forEach((tb, tbIdx) => {
        tabs.push({
          id: `tab-${folhaReal}-${tbIdx}`,
          rotulo: `TABELA ${tabs.length + 1}`,
          titulo: tb.titulo,
          folha: folhaReal,
        })
      })
    })

    setEstruturaTextual(itensTextuais)
    setListaFiguras(figs)
    setListaQuadros(quads)
    setListaTabelas(tabs)
  }

  const recalcularPaginasReferencias = () => {
    if (!editorReferencias) return

    const filhosRef = Array.from(editorReferencias.view.dom.children) as HTMLElement[]
    const paginasRef: string[][] = []
    let atual: string[] = []
    let alturaAtual = 0

    for (const el of filhosRef) {
      const textoLimpo = (el.textContent || '').trim()
      if (!textoLimpo) continue

      const estilos = window.getComputedStyle(el)
      const margem =
        (parseFloat(estilos.marginTop) || 0) + (parseFloat(estilos.marginBottom) || 0)
      const alturaBloco = Math.max(el.getBoundingClientRect().height + margem, 24)

      if (atual.length > 0 && alturaAtual + alturaBloco > ALTURA_UTIL_REFERENCIAS_PX) {
        paginasRef.push(atual)
        atual = []
        alturaAtual = 0
      }

      atual.push(el.outerHTML)
      alturaAtual += alturaBloco
    }

    if (atual.length > 0) {
      paginasRef.push(atual)
    }

    setPaginasReferencias(paginasRef.length > 0 ? paginasRef : [[]])
  }

  useEffect(() => {
    if (!editor) return

    const atualizarEstado = () => {
      const jsonDoc = editor.getJSON()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(jsonDoc))

      const hora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      setStatusSalvo(`Salvo localmente às ${hora}`)

      const fonteNoCursor = editor.getAttributes('textStyle').fontFamily
      if (fonteNoCursor) {
        setFonteAtual(fonteNoCursor)
      }

      requestAnimationFrame(() => {
        recalcularPaginas()
      })
    }

    const aoCarregarImagemNoEditor = (ev: Event) => {
      const alvo = ev.target as HTMLElement | null
      if (alvo && alvo.tagName === 'IMG') {
        requestAnimationFrame(() => {
          recalcularPaginas()
        })
      }
    }

    const domEditor = editor.view.dom
    atualizarEstado()
    editor.on('update', atualizarEstado)
    editor.on('selectionUpdate', atualizarEstado)
    domEditor.addEventListener('load', aoCarregarImagemNoEditor, true)
    window.addEventListener('resize', recalcularPaginas)

    return () => {
      editor.off('update', atualizarEstado)
      editor.off('selectionUpdate', atualizarEstado)
      domEditor.removeEventListener('load', aoCarregarImagemNoEditor, true)
      window.removeEventListener('resize', recalcularPaginas)
    }
  }, [editor, fonteAtual, folhasPreTextuaisContadas, orientacaoPorFolha])

  useEffect(() => {
    if (!editorReferencias) return

    const atualizarRef = () => {
      localStorage.setItem(REF_STORAGE_KEY, JSON.stringify(editorReferencias.getJSON()))
      requestAnimationFrame(() => {
        recalcularPaginasReferencias()
      })
    }

    atualizarRef()
    editorReferencias.on('update', atualizarRef)
    window.addEventListener('resize', recalcularPaginasReferencias)

    return () => {
      editorReferencias.off('update', atualizarRef)
      window.removeEventListener('resize', recalcularPaginasReferencias)
    }
  }, [editorReferencias])

  const atualizarCampo = <K extends keyof DadosTrabalhoUfsm>(
    campo: K,
    valor: DadosTrabalhoUfsm[K],
  ) => {
    setDadosTrabalho((anterior) => ({ ...anterior, [campo]: valor }))
  }

  const adicionarApendiceExtra = () => {
    setDadosTrabalho((ant) => ({
      ...ant,
      apendicesExtras: [...ant.apendicesExtras, { titulo: '', texto: '' }],
    }))
  }

  const atualizarApendiceExtra = (
    idx: number,
    campo: keyof ItemComplementarPos,
    valor: string,
  ) => {
    setDadosTrabalho((ant) => ({
      ...ant,
      apendicesExtras: ant.apendicesExtras.map((item, i) =>
        i === idx ? { ...item, [campo]: valor } : item,
      ),
    }))
  }

  const removerApendiceExtra = (idx: number) => {
    setDadosTrabalho((ant) => ({
      ...ant,
      apendicesExtras: ant.apendicesExtras.filter((_, i) => i !== idx),
    }))
  }

  const adicionarAnexoExtra = () => {
    setDadosTrabalho((ant) => ({
      ...ant,
      anexosExtras: [...ant.anexosExtras, { titulo: '', texto: '' }],
    }))
  }

  const atualizarAnexoExtra = (
    idx: number,
    campo: keyof ItemComplementarPos,
    valor: string,
  ) => {
    setDadosTrabalho((ant) => ({
      ...ant,
      anexosExtras: ant.anexosExtras.map((item, i) =>
        i === idx ? { ...item, [campo]: valor } : item,
      ),
    }))
  }

  const removerAnexoExtra = (idx: number) => {
    setDadosTrabalho((ant) => ({
      ...ant,
      anexosExtras: ant.anexosExtras.filter((_, i) => i !== idx),
    }))
  }

  const trocarFonte = (novaFonte: string) => {
    setFonteAtual(novaFonte)
    if (editor) {
      if (editor.state.selection.empty) {
        editor.chain().focus().selectAll().setFontFamily(novaFonte).run()
      } else {
        editor.chain().focus().setFontFamily(novaFonte).run()
      }
    }
    if (editorReferencias) {
      editorReferencias.chain().setFontFamily(novaFonte).run()
    }
  }

  const irParaElementoId = (elementId: string) => {
    setModoVisualizacao('folhas')
    if (window.innerWidth < 1100) setPainelLateralAberto(false)
    window.setTimeout(() => {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 30)
  }

  const irParaSecao = (pos: number) => {
    if (!editor) return
    setModoVisualizacao('escrever')
    if (window.innerWidth < 1100) setPainelLateralAberto(false)
    window.setTimeout(() => {
      editor.chain().focus().setTextSelection(pos).run()
      const domNode = editor.view.domAtPos(pos).node as HTMLElement
      const elementoAlvo =
        domNode.nodeType === Node.ELEMENT_NODE ? domNode : domNode.parentElement
      elementoAlvo?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 30)
  }

  const exportarPdfLimpo = () => {
    const paginasOriginais = Array.from(
      document.querySelectorAll('.pages-stack > .a4-page'),
    ) as HTMLElement[]

    if (paginasOriginais.length === 0) return

    const folhasHtml = paginasOriginais
      .map((pag) => {
        const clone = pag.cloneNode(true) as HTMLElement
        clone.querySelectorAll('.page-orientation-toggle, .page-badge').forEach((el) => el.remove())
        const ehPaisagem = pag.classList.contains('is-paisagem')
        const ehPreSheet = pag.classList.contains('pre-sheet')
        return `<div class="pdf-sheet ${ehPaisagem ? 'pdf-paisagem' : 'pdf-retrato'} ${ehPreSheet ? 'pre-sheet' : ''}">${clone.innerHTML}</div>`
      })
      .join('')

    const janelaPdf = window.open('', '_blank', 'width=960,height=720')
    if (!janelaPdf) {
      setStatusSalvo('Permita pop-ups no navegador para gerar o PDF')
      return
    }

    janelaPdf.document.write(`
      <!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8" />
          <title>${dadosTrabalho.titulo.trim() || 'Trabalho MDT UFSM'}</title>
          <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
          <style>
            @page {
              size: A4 portrait;
              margin: 0;
            }
            @page paisagem { size: A4 landscape; margin: 0; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              background: #ffffff;
              color: #000000;
              font-family: ${fonteAtual};
            }
            .pdf-sheet {
              position: relative;
              width: 21cm;
              height: 29.7cm;
              padding: 3cm 2cm 2cm 3cm;
              page-break-after: always;
              break-after: page;
              font-size: 12pt;
              line-height: 1.5;
              overflow: hidden;
            }
            .pdf-sheet:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            .pdf-paisagem {
              width: 29.7cm;
              height: 21cm;
              page: paisagem;
            }
            .page-number {
              position: absolute;
              top: 2cm;
              right: 2cm;
              font-size: 10pt;
              line-height: 1;
            }
            .pre-sheet {
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .capa-cabecalho, .capa-autor, .capa-bloco-titulo, .capa-rodape { text-align: center; font-size: 14pt; line-height: 1.15; }
            .capa-cabecalho { text-transform: uppercase; }
            .fr-autor { text-align: center; font-weight: 400; }
            .fr-bloco-titulo { text-align: center; margin: 42pt 0; }
            .fr-titulo { font-weight: 700; text-transform: uppercase; margin: 0; }
            .fr-subtitulo { font-weight: 400; text-transform: uppercase; display: inline; }
            .fr-nota-orientacao { display: flex; flex-direction: column; gap: 28pt; }
            .fr-nota { margin-left: 7cm; text-align: justify; line-height: 1.15; font-size: 12pt; }
            .fr-orientacao { margin-left: 7cm; text-align: left; line-height: 1.15; font-size: 12pt; }
            .fr-rodape { text-align: center; line-height: 1.15; font-size: 12pt; }
            .fc-fomento { text-align: center; font-size: 10pt; line-height: 1.25; max-width: 13cm; margin: 0 auto; }
            .fc-caixa { border: 1px solid #222222; padding: 14pt 16pt; max-width: 12.5cm; margin: 0 auto; font-size: 10pt; line-height: 1.25; }
            .fc-declaracao { max-width: 12.5cm; margin: 12pt auto 0; font-size: 10pt; line-height: 1.25; text-align: justify; }
            .fa-banca { display: flex; flex-direction: column; gap: 24pt; margin-top: 16pt; }
            .fa-membro { text-align: center; font-weight: 700; line-height: 1.15; }
            .fa-linha { width: 11cm; max-width: 100%; border-top: 1px solid #000000; margin: 0 auto 4pt; }
            .dedicatoria-sheet { display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 7cm; }
            .dedicatoria-texto { margin-left: 6.5cm; text-align: justify; line-height: 1.5; font-size: 12pt; }
            .agradecimentos-corpo p { margin: 0 0 12pt; text-align: justify; text-indent: 1.25cm; line-height: 1.5; font-size: 12pt; }
            .epigrafe-sheet { display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 3.5cm; }
            .epigrafe-bloco { margin-left: 6.5cm; text-align: justify; line-height: 1.5; font-size: 12pt; }
            .epigrafe-autoria { margin-top: 8pt; text-align: right; line-height: 1.5; font-size: 12pt; }
            .resumo-titulo-secao { text-align: center; font-weight: 700; text-transform: uppercase; line-height: 1.5; margin: 0 0 24pt; font-size: 12pt; }
            .resumo-cabecalho-obra { text-align: center; line-height: 1.15; margin: 0 0 22pt; }
            .resumo-corpo { text-align: justify; line-height: 1.15; margin: 0 0 22pt; text-indent: 0; }
            .resumo-palavras { text-align: left; line-height: 1.15; margin: 0; }
            .lista-vazia-aviso { margin: 0; font-size: 11pt; line-height: 1.5; color: #555b64; font-style: italic; }
            .lista-itens, .sumario-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8pt; line-height: 1.5; }
            .lista-linha, .sumario-item { display: flex; align-items: baseline; justify-content: space-between; gap: 8pt; }
            .lista-pontilhado { flex: 1; border-bottom: 1px dotted #444444; margin: 0 4pt; transform: translateY(-2px); }
            .sumario-titulo-1 { font-weight: 700; text-transform: uppercase; }
            .sumario-titulo-2 { font-weight: 400; text-transform: uppercase; padding-left: 14pt; }
            .sumario-titulo-3 { font-weight: 700; text-transform: none; padding-left: 28pt; }
            .sumario-titulo-4 { font-weight: 400; text-transform: none; padding-left: 42pt; }
            .referencias-lista { display: flex; flex-direction: column; gap: 12pt; }
            .referencias-lista p, .referencia-item { margin: 0; text-align: left; text-indent: 0; line-height: 1.15; font-size: 12pt; }
            .pos-titulo-numerado { text-align: center; font-weight: 700; text-transform: uppercase; line-height: 1.5; margin: 0 0 24pt; font-size: 12pt; }
            .pos-texto-justificado p, .glossario-item { margin: 0 0 12pt; text-align: justify; text-indent: 1.25cm; line-height: 1.5; font-size: 12pt; }
            .page-content-flow { counter-reset: mdt-alinea; }
            .page-content-flow h1, .page-content-flow h2, .page-content-flow h3, .page-content-flow h4, .page-content-flow p:not(.mdt-alinea):not(.mdt-subalinea) { counter-reset: mdt-alinea; }
            .page-content-flow p.mdt-alinea { counter-increment: mdt-alinea; margin: 0 0 6pt; padding-left: 1.85cm; text-indent: -0.6cm; text-align: justify; line-height: 1.5; }
            .page-content-flow p.mdt-alinea::before { content: counter(mdt-alinea, lower-alpha) ") "; font-weight: 400; }
            .page-content-flow p.mdt-subalinea { margin: 0 0 6pt; padding-left: 2.35cm; text-indent: -0.5cm; text-align: justify; line-height: 1.5; }
            .page-content-flow p.mdt-subalinea::before { content: "- "; font-weight: 400; }
            .page-content-flow blockquote { margin: 12pt 0 12pt 4cm; padding: 0; font-size: 10pt; line-height: 1; text-align: justify; text-indent: 0; }
            .page-content-flow blockquote p { margin: 0; font-size: 10pt; line-height: 1; text-align: justify; text-indent: 0; }
            .page-content-flow p.nota-rodape-bloco { position: relative; margin: 4pt 0 4pt; padding-top: 5pt; font-size: 10pt; line-height: 1.15; text-align: justify; text-indent: 0; }
            .page-content-flow p.nota-rodape-bloco:first-child::before { content: ""; position: absolute; top: 0; left: 0; width: 5cm; border-top: 1px solid #000000; }
            .page-content-flow p.bloco-mdt-titulo { font-size: 10pt; font-weight: 400; font-style: normal; line-height: 1.15; text-align: left; text-indent: 0; margin: 4pt 0; break-after: avoid; page-break-after: avoid; }
            .page-content-flow p.bloco-mdt-fonte { font-size: 10pt; font-weight: 400; font-style: normal; line-height: 1.15; text-align: left; text-indent: 0; margin: 4pt 0; break-before: avoid; page-break-before: avoid; }
            .page-content-flow img.figura-imagem { display: block; max-width: 100%; max-height: 13.5cm; width: auto; height: auto; margin: 6pt auto; break-inside: avoid; page-break-inside: avoid; }
            .page-content-flow .quadro-tabela { width: 100%; border-collapse: collapse; font-size: 10pt; line-height: 1.25; }
            .page-content-flow .quadro-tabela th, .page-content-flow .quadro-tabela td { border: 1px solid #111111; padding: 6pt 8pt; text-align: left; }
            .page-content-flow .tabela-ibge { width: 100%; border-collapse: collapse; border-top: 1.5px solid #111111; border-bottom: 1.5px solid #111111; font-size: 10pt; line-height: 1.25; }
            .page-content-flow .tabela-ibge.tabela-parte-continua { border-bottom: none; }
            .page-content-flow .tabela-ibge th, .page-content-flow .tabela-ibge td { border-left: none; border-right: none; border-top: none; border-bottom: none; padding: 6pt 8pt; text-align: left; }
            .page-content-flow .tabela-ibge th { font-weight: 700; border-bottom: 1.5px solid #111111; }
            .page-content-flow .tabela-ibge tr:last-child td { border-bottom: none; }
            .page-content-flow h1 { font-size: 12pt; font-weight: 700; text-transform: uppercase; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
            .page-content-flow h2 { font-size: 12pt; font-weight: 400; text-transform: uppercase; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
            .page-content-flow h3 { font-size: 12pt; font-weight: 700; font-style: normal; text-transform: none; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
            .page-content-flow h4 { font-size: 12pt; font-weight: 400; font-style: normal; text-transform: none; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
            .page-content-flow p { margin: 0 0 12pt; text-align: justify; text-indent: 1.25cm; line-height: 1.5; }
          </style>
        </head>
        <body>
          ${folhasHtml}
          <script>
            window.onload = function () {
              setTimeout(function () {
                window.print();
              }, 200);
            };
          </script>
        </body>
      </html>
    `)
    janelaPdf.document.close()
    setStatusSalvo('Janela de exportação PDF aberta (selecione "Salvar como PDF")')
  }

  const exportarDocx = async () => {
    if (!editor) return
    setStatusSalvo('Gerando arquivo .docx...')
    try {
      const htmls: string[] = []
      const entradas: OrientacaoPagina[] = []
      paginasTextuais.forEach((pagina, i) => {
        const o = orientacaoPorFolha[folhasPreTextuaisContadas + i + 1] || 'retrato'
        pagina.corpo.forEach((h) => {
          htmls.push(h)
          entradas.push(o)
        })
      })
      const orientacaoBlocos: OrientacaoPagina[] = []
      let k = 0
      for (const el of Array.from(editor.view.dom.children) as HTMLElement[]) {
        if (ehBlocoNotaRodape(el, (el.textContent || '').trim())) {
          orientacaoBlocos.push('retrato')
          continue
        }
        orientacaoBlocos.push(entradas[k] || 'retrato')
        if (el.tagName === 'TABLE') {
          while (
            k < htmls.length &&
            !(htmls[k].startsWith('<table') && !htmls[k].includes('tabela-parte-continua'))
          )
            k++
        }
        k++
      }
      //console.log('Blocos paginados:', orientacaoBlocos.length, '| blocos do editor:', editor.view.dom.children.length)
      const blob = await gerarDocx({
        dados: dadosTrabalho,
        corpo: Array.from(editor.view.dom.children) as HTMLElement[],
        referencias: editorReferencias
          ? (Array.from(editorReferencias.view.dom.children) as HTMLElement[])
          : [],
        fonte: /arial|sans|helvetica/i.test(fonteAtual) ? 'Arial' : 'Times New Roman',
        notaApresentacao: montarNotaApresentacao(dadosTrabalho),
        sumario: entradasSumario,
        apendices: todosApendices,
        anexos: todosAnexos,
        ehNota: ehBlocoNotaRodape,
        formula: formatarExpressaoLegivel,
        orientacaoBlocos,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'trabalho-mdt-ufsm.docx'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatusSalvo('Arquivo .docx exportado com sucesso')
    } catch (erro) {
      console.error('Erro ao exportar .docx:', erro)
      setStatusSalvo('Não foi possível gerar o .docx (veja o console do navegador)')
    }
  }

  const exportarJson = () => {
    if (!editor) return
    const dados = {
      versao: 43,
      atualizadoEm: new Date().toISOString(),
      fontePadrao: fonteAtual,
      dadosTrabalho,
      orientacaoPorFolha,
      conteudo: editor.getJSON(),
      referencias: editorReferencias?.getJSON() ?? null,
    }
    const blob = new Blob([JSON.stringify(dados, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'tese-rascunho-ufsm.json'
    link.click()
    URL.revokeObjectURL(url)
    setStatusSalvo('Arquivo .json exportado para o computador')
  }

  const importarJson = (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0]
    if (!arquivo || !editor) return

    const leitor = new FileReader()
    leitor.onload = () => {
      try {
        if (typeof leitor.result !== 'string') return
        const parsed = JSON.parse(leitor.result)
        const conteudoParaCarregar = parsed.conteudo ?? parsed

        if (parsed.fontePadrao) {
          setFonteAtual(parsed.fontePadrao)
        }
        if (parsed.dadosTrabalho) {
          const dadosMesclados = {
            ...DADOS_INICIAIS,
            ...parsed.dadosTrabalho,
            apendicesExtras: Array.isArray(parsed.dadosTrabalho.apendicesExtras)
              ? parsed.dadosTrabalho.apendicesExtras
              : [],
            anexosExtras: Array.isArray(parsed.dadosTrabalho.anexosExtras)
              ? parsed.dadosTrabalho.anexosExtras
              : [],
          }
          setDadosTrabalho(dadosMesclados)
          localStorage.setItem(META_STORAGE_KEY, JSON.stringify(dadosMesclados))
        }
        if (parsed.orientacaoPorFolha) {
          setOrientacaoPorFolha(parsed.orientacaoPorFolha)
          localStorage.setItem(
            ORIENTACAO_STORAGE_KEY,
            JSON.stringify(parsed.orientacaoPorFolha),
          )
        }

        editor.commands.setContent(conteudoParaCarregar)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conteudoParaCarregar))

        if (parsed.referencias && editorReferencias) {
          editorReferencias.commands.setContent(parsed.referencias)
          localStorage.setItem(REF_STORAGE_KEY, JSON.stringify(parsed.referencias))
        }

        setStatusSalvo(`Arquivo carregado: ${arquivo.name}`)
      } catch {
        setStatusSalvo('Não foi possível ler o arquivo selecionado')
      }
    }
    leitor.readAsText(arquivo)
    evento.target.value = ''
  }

  const palavrasResumo = dadosTrabalho.resumoTexto.trim()
    ? dadosTrabalho.resumoTexto.trim().split(/\s+/).length
    : 0
  const palavrasAbstract = dadosTrabalho.abstractTexto.trim()
    ? dadosTrabalho.abstractTexto.trim().split(/\s+/).length
    : 0

  const paragrafosAgradecimentos = dadosTrabalho.agradecimentosTexto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)

  const entradasAbreviaturas = dadosTrabalho.abreviaturasTexto
    .split(/\n+/)
    .map((a) => a.trim())
    .filter(Boolean)

  const entradasSimbolos = dadosTrabalho.simbolosTexto
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const entradasListaApendices = dadosTrabalho.listaApendicesTexto
    .split(/\n+/)
    .map((a) => a.trim())
    .filter(Boolean)

  const entradasListaAnexos = dadosTrabalho.listaAnexosTexto
    .split(/\n+/)
    .map((a) => a.trim())
    .filter(Boolean)

  const linhasErrata = dadosTrabalho.errataTexto
    .split(/\n+/)
    .map((e) => e.trim())
    .filter(Boolean)

  const entradasGlossario = dadosTrabalho.glossarioTexto
    .split(/\n+/)
    .map((g) => g.trim())
    .filter(Boolean)

  const entradasSumario: {
    id: string
    nivel: number
    texto: string
    folha: number
    alvoId?: string
    pos?: number
  }[] = [
    ...estruturaTextual.map((item) => ({
      id: item.id,
      nivel: item.nivel,
      texto: item.texto,
      folha: item.folha,
      pos: item.pos,
    })),
    {
      id: 'sumario-referencias',
      nivel: 1,
      texto: 'REFERÊNCIAS',
      folha: folhaReferenciasInicialNum,
      alvoId: 'folha-referencias',
    },
    ...(dadosTrabalho.incluirGlossario && folhaGlossarioNum !== null
      ? [
          {
            id: 'sumario-glossario',
            nivel: 1,
            texto: 'GLOSSÁRIO',
            folha: folhaGlossarioNum,
            alvoId: 'folha-glossario',
          },
        ]
      : []),
    ...apendicesComFolha.map((ap) => ({
      id: `sumario-${ap.elementId}`,
      nivel: 1,
      texto: ap.tituloFormatado,
      folha: ap.folha,
      alvoId: ap.elementId,
    })),
    ...anexosComFolha.map((ax) => ({
      id: `sumario-${ax.elementId}`,
      nivel: 1,
      texto: ax.tituloFormatado,
      folha: ax.folha,
      alvoId: ax.elementId,
    })),
  ]

  return (
    <div className="app-container">
      <header className="topbar">
        <div className="titlebar">
          <div className="titlebar-start">
            <button
              type="button"
              className="icon-btn"
              title={painelLateralAberto ? 'Ocultar painel lateral' : 'Mostrar painel lateral'}
              aria-label={painelLateralAberto ? 'Ocultar painel lateral' : 'Mostrar painel lateral'}
              aria-pressed={painelLateralAberto}
              onClick={() => setPainelLateralAberto((v) => !v)}
            >
              <PanelLeft size={18} />
            </button>
            <span className="app-mark" aria-hidden="true">
              <FileText size={18} />
            </span>
            <div className="doc-identity">
              <h1 className="brand-title" title={dadosTrabalho.titulo.trim() || 'Trabalho sem título'}>
                {dadosTrabalho.titulo.trim() || 'Trabalho sem título'}
              </h1>
              <p className="brand-subtitle">
                Editor MDT UFSM · {dadosTrabalho.tipoTrabalho} · {statusSalvo}
              </p>
            </div>
          </div>

          <div className="titlebar-actions">
              <button type="button" className="btn btn-quiet" title="Salvar o trabalho em arquivo .json" onClick={exportarJson}>
                <Download size={15} />
                <span className="btn-label">Salvar</span>
              </button>

              <button
                type="button"
                className="btn btn-quiet"
                title="Abrir um trabalho salvo em .json"
                onClick={() => inputArquivoRef.current?.click()}
              >
                <FolderOpen size={15} />
                <span className="btn-label">Abrir</span>
              </button>

              <input
                ref={inputArquivoRef}
                type="file"
                accept=".json,application/json"
                onChange={importarJson}
                style={{ display: 'none' }}
              />

              <button
                type="button"
                title="Gerar PDF limpo das folhas A4"
                className="btn"
                onClick={exportarPdfLimpo}
              >
                <FileDown size={15} />
                <span className="btn-label">PDF</span>
              </button>

              <button
                type="button"
                title="Exportar documento no formato Word (.docx)"
                className="btn btn-primary"
                onClick={exportarDocx}
              >
                <FileDown size={15} />
                <span className="btn-label">Exportar .docx</span>
              </button>

            <span className="titlebar-sep" aria-hidden="true" />

            <button
              type="button"
              className="icon-btn"
              title={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
              aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
              onClick={() => setTema((t) => (t === 'escuro' ? 'claro' : 'escuro'))}
            >
              {tema === 'escuro' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>

        <div className="abas-documentos" role="tablist" aria-label="Documentos abertos">
          {abertos.map((id) => {
            const meta = biblioteca.find((m) => m.id === id)
            const nome =
              id === docAtivoId
                ? dadosTrabalho.titulo.trim() || 'Sem título'
                : meta?.nome || 'Sem título'
            return (
              <div
                key={id}
                role="tab"
                aria-selected={id === docAtivoId}
                className={`aba-documento${id === docAtivoId ? ' is-ativa' : ''}`}
              >
                <button
                  type="button"
                  className="aba-titulo"
                  title={nome}
                  onClick={() => void abrirOuAlternarDocumento(id)}
                >
                  <FileText size={14} />
                  <span>{nome}</span>
                </button>
                <button
                  type="button"
                  className="aba-fechar"
                  aria-label={`Fechar ${nome}`}
                  onClick={() => void fecharDocumento(id)}
                >
                  ×
                </button>
              </div>
            )
          })}
          <button
            type="button"
            className="aba-acao"
            title="Novo documento"
            onClick={() => void criarNovoDocumento()}
          >
            <Plus size={14} />
          </button>
          <div className="aba-menu-wrap">
            <button
              type="button"
              className="aba-acao aba-acao-texto"
              onClick={() => setMenuArquivosAberto((v) => !v)}
            >
              <FolderOpen size={14} />
              <span>Arquivos</span>
            </button>
            {menuArquivosAberto && (
              <div className="aba-menu">
                {biblioteca.length === 0 ? (
                  <p className="aba-menu-vazio">Nenhum documento salvo.</p>
                ) : (
                  biblioteca.map((m) => (
                    <div key={m.id} className="aba-menu-item">
                      <button
                        type="button"
                        className="aba-menu-abrir"
                        onClick={() => void abrirOuAlternarDocumento(m.id)}
                      >
                        <span className="aba-menu-nome">
                          {m.id === docAtivoId ? dadosTrabalho.titulo.trim() || 'Sem título' : m.nome}
                        </span>
                        <span className="aba-menu-info">
                          {abertos.includes(m.id) ? 'aberto · ' : ''}
                          {new Date(m.atualizadoEm).toLocaleString('pt-BR')}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="aba-menu-excluir"
                        title="Excluir definitivamente"
                        onClick={() => void excluirDocumentoDaBiblioteca(m.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className="toolbar"
          role="toolbar"
          aria-label="Formatação do texto"
          onClickCapture={() => {
            if (modoVisualizacao === 'folhas') setModoVisualizacao('escrever')
          }}
        >
          <div className="toolbar-group" aria-label="Fonte e destaque">
            <select
              aria-label="Selecionar fonte do MDT"
              className="font-select"
              value={fonteAtual}
              onChange={(e) => trocarFonte(e.target.value)}
            >
              {FONTES_MDT.map((fonte) => (
                <option key={fonte.rotulo} value={fonte.valorCss}>
                  {fonte.rotulo}
                </option>
              ))}
            </select>
          </div>

          <div className="toolbar-group" aria-label="Negrito e itálico">
            <button
              type="button"
              title="Negrito"
              className={`btn ${editor?.isActive('bold') || editorReferencias?.isActive('bold') ? 'is-active' : ''}`}
              onClick={() => {
                if (editorReferencias?.isFocused) {
                  editorReferencias.chain().focus().toggleBold().run()
                } else {
                  editor?.chain().focus().toggleBold().run()
                }
              }}
            >
              <Bold size={15} />
            </button>

            <button
              type="button"
              title="Itálico"
              className={`btn ${editor?.isActive('italic') || editorReferencias?.isActive('italic') ? 'is-active' : ''}`}
              onClick={() => {
                if (editorReferencias?.isFocused) {
                  editorReferencias.chain().focus().toggleItalic().run()
                } else {
                  editor?.chain().focus().toggleItalic().run()
                }
              }}
            >
              <Italic size={15} />
            </button>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              title="Parágrafo normal do MDT (recuo de 1,25 cm, justificado)"
              className={`btn ${
                editor?.isActive('paragraph') &&
                !editor?.isActive('paragraph', { class: 'mdt-alinea' }) &&
                !editor?.isActive('paragraph', { class: 'mdt-subalinea' })
                  ? 'is-active'
                  : ''
              }`}
              onClick={() =>
                editor
                  ?.chain()
                  .focus()
                  .setParagraph()
                  .updateAttributes('paragraph', { class: null })
                  .run()
              }
            >
              <Type size={15} />
              <span className="btn-label btn-label-opcional">Parágrafo</span>
            </button>

            <button
              type="button"
              title="Seção primária (1 INTRODUÇÃO): maiúsculas e negrito"
              className={`btn ${editor?.isActive('heading', { level: 1 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              <Heading1 size={15} />
              <span className="btn-label btn-label-opcional">Seção 1</span>
            </button>

            <button
              type="button"
              title="Seção secundária (1.1 ...): maiúsculas"
              className={`btn ${editor?.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 size={15} />
              <span className="btn-label btn-label-opcional">Seção 2</span>
            </button>

            <button
              type="button"
              title="Seção terciária (1.1.1 ...): negrito"
              className={`btn ${editor?.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            >
              <Heading3 size={15} />
              <span className="btn-label btn-label-opcional">Seção 3</span>
            </button>

            <button
              type="button"
              title="Seção quaternária (1.1.1.1 ...): minúsculas sem negrito"
              className={`btn ${editor?.isActive('heading', { level: 4 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 4 }).run()}
            >
              <Heading4 size={15} />
              <span className="btn-label btn-label-opcional">Seção 4</span>
            </button>

            <button
              type="button"
              title="Alínea no padrão MDT: a), b), c) com recuo"
              className={`btn ${editor?.isActive('paragraph', { class: 'mdt-alinea' }) ? 'is-active' : ''}`}
              onClick={() => {
                const ativo = editor?.isActive('paragraph', { class: 'mdt-alinea' })
                editor
                  ?.chain()
                  .focus()
                  .setParagraph()
                  .updateAttributes('paragraph', { class: ativo ? null : 'mdt-alinea' })
                  .run()
              }}
            >
              <List size={15} />
              <span className="btn-label">Alínea</span>
            </button>

            <button
              type="button"
              title="Subalínea no padrão MDT: hífen (-) sob a primeira letra da alínea"
              className={`btn ${editor?.isActive('paragraph', { class: 'mdt-subalinea' }) ? 'is-active' : ''}`}
              onClick={() => {
                const ativo = editor?.isActive('paragraph', { class: 'mdt-subalinea' })
                editor
                  ?.chain()
                  .focus()
                  .setParagraph()
                  .updateAttributes('paragraph', { class: ativo ? null : 'mdt-subalinea' })
                  .run()
              }}
            >
              <CornerDownRight size={15} />
              <span className="btn-label">Subalínea</span>
            </button>

          </div>

          <div className="toolbar-group" aria-label="Citações e notas">
            <button
              type="button"
              title="Citação direta com mais de 3 linhas (recuo 4 cm, fonte 10, espaço simples)"
              className={`btn ${editor?.isActive('blockquote') ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote size={15} />
              <span className="btn-label">Citação longa</span>
            </button>

            <button
              type="button"
              title="Inserir supressão em citação [...]"
              className="btn"
              onClick={inserirSupressaoCitacao}
            >
              <MinusSquare size={15} />
              <span className="btn-label">[...]</span>
            </button>

            <button
              type="button"
              title="Destacar seleção em negrito e inserir [grifo nosso]"
              className="btn"
              onClick={() => aplicarGrifoCitacao('[grifo nosso]')}
            >
              <Highlighter size={15} />
              <span className="btn-label">Grifo nosso</span>
            </button>

            <button
              type="button"
              title="Destacar seleção em negrito e inserir [grifo do autor]"
              className="btn"
              onClick={() => aplicarGrifoCitacao('[grifo do autor]')}
            >
              <Highlighter size={15} />
              <span className="btn-label">Grifo do autor</span>
            </button>

            <button
              type="button"
              title="Inserir referência curta autor-data no texto"
              className="btn"
              onClick={inserirReferenciaCurta}
            >
              <BookMarked size={15} />
              <span className="btn-label">Ref. curta</span>
            </button>

            <button
              type="button"
              title="Inserir chamada numerada e nota de rodapé com filete de 5 cm e fonte 10pt"
              className="btn"
              onClick={inserirNotaRodape}
            >
              <FileText size={15} />
              <span className="btn-label">Nota rodapé</span>
            </button>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              title="Escolher imagem e inserir Figura no padrão do MDT"
              className="btn"
              onClick={() => inserirBlocoMdt('figura')}
            >
              <ImageIcon size={15} />
              <span className="btn-label btn-label-opcional">Figura</span>
            </button>

            <input
              ref={inputImagemRef}
              type="file"
              accept="image/*"
              onChange={inserirFiguraComArquivo}
              style={{ display: 'none' }}
            />

            <button
              type="button"
              title="Inserir bloco de Quadro no padrão do MDT"
              className="btn"
              onClick={() => inserirBlocoMdt('quadro')}
            >
              <LayoutGrid size={15} />
              <span className="btn-label btn-label-opcional">Quadro</span>
            </button>

            <button
              type="button"
              title="Configurar e inserir Tabela no padrão IBGE / MDT"
              className="btn"
              onClick={() => inserirBlocoMdt('tabela')}
            >
              <TableIcon size={15} />
              <span className="btn-label btn-label-opcional">Tabela</span>
            </button>

            <button
              type="button"
              title="Inserir equação numerada (aceita fórmula simples ou LaTeX)"
              className="btn"
              onClick={() => {
                setEquacaoExpressaoInput('Y = \\beta_0 + \\beta_1 X_1 + \\varepsilon')
                setEquacaoFonteInput('')
                setModalEquacaoAberto(true)
              }}
            >
              <Sigma size={15} />
              <span className="btn-label btn-label-opcional">Equação</span>
            </button>
          </div>

        </div>
      </header>

      {modalEquacaoAberto && (
        <div className="modal-backdrop" onClick={() => setModalEquacaoAberto(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={confirmarInsercaoEquacao}
          >
            <h2 className="modal-title">Inserir equação numerada</h2>
            <p className="modal-subtitle">
              Digite uma expressão simples ou em LaTeX. A numeração (1), (2)... sai alinhada à direita.
            </p>

            <div className="meta-field" style={{ marginBottom: 10 }}>
              <label className="meta-label" htmlFor="modalEquacaoExpressao">
                Expressão ou código LaTeX
              </label>
              <textarea
                id="modalEquacaoExpressao"
                className="meta-textarea"
                style={{ minHeight: 72 }}
                value={equacaoExpressaoInput}
                onChange={(e) => setEquacaoExpressaoInput(e.target.value)}
                placeholder={'Ex.: \\frac{1}{n} \\sum_{i=1}^{n} x_i'}
              />
            </div>

            <div className="meta-field">
              <label className="meta-label" htmlFor="modalEquacaoFonte">
                Fonte / observação opcional (abaixo da equação)
              </label>
              <input
                id="modalEquacaoFonte"
                type="text"
                className="meta-input"
                value={equacaoFonteInput}
                onChange={(e) => setEquacaoFonteInput(e.target.value)}
                placeholder="Ex.: Fonte: Elaborado pelo autor (2026)."
              />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setModalEquacaoAberto(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Inserir equação
              </button>
            </div>
          </form>
        </div>
      )}

      {modalTabelaAberto && (
        <div className="modal-backdrop" onClick={() => setModalTabelaAberto(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={confirmarInsercaoTabela}
          >
            <h2 className="modal-title">Inserir tabela (MDT / IBGE)</h2>
            <p className="modal-subtitle">
              Título e fonte em tamanho 10pt, com traços horizontais e laterais abertas.
            </p>

            <div className="meta-field" style={{ marginBottom: 10 }}>
              <label className="meta-label" htmlFor="modalTabelaTitulo">
                Título da tabela
              </label>
              <input
                id="modalTabelaTitulo"
                type="text"
                className="meta-input"
                value={tabelaTituloInput}
                onChange={(e) => setTabelaTituloInput(e.target.value)}
                placeholder="Ex.: Distribuição dos participantes por setor"
              />
            </div>

            <div className="modal-grid-2">
              <div className="meta-field">
                <label className="meta-label" htmlFor="modalTabelaLinhas">
                  Linhas de dados
                </label>
                <input
                  id="modalTabelaLinhas"
                  type="number"
                  min={1}
                  max={30}
                  className="meta-input"
                  value={tabelaLinhasInput}
                  onChange={(e) => setTabelaLinhasInput(Number(e.target.value))}
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="modalTabelaColunas">
                  Colunas
                </label>
                <input
                  id="modalTabelaColunas"
                  type="number"
                  min={1}
                  max={10}
                  className="meta-input"
                  value={tabelaColunasInput}
                  onChange={(e) => setTabelaColunasInput(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="meta-field">
              <label className="meta-label" htmlFor="modalTabelaFonte">
                Fonte / notas (abaixo da tabela)
              </label>
              <input
                id="modalTabelaFonte"
                type="text"
                className="meta-input"
                value={tabelaFonteInput}
                onChange={(e) => setTabelaFonteInput(e.target.value)}
                placeholder="Ex.: Fonte: Elaborado pelo autor (2026)."
              />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setModalTabelaAberto(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Inserir tabela
              </button>
            </div>
          </form>
        </div>
      )}

      <main className={`workspace ${painelLateralAberto ? '' : 'sidebar-collapsed'}`}>
        <aside className="sidebar" aria-label="Painel lateral">
          <div className="sidebar-tabs">
            <button
              type="button"
              className={`tab-btn ${abaLateral === 'dados' ? 'is-active' : ''}`}
              onClick={() => setAbaLateral('dados')}
            >
              <BookOpen size={13} />
              Dados
            </button>

            <button
              type="button"
              className={`tab-btn ${abaLateral === 'estrutura' ? 'is-active' : ''}`}
              onClick={() => setAbaLateral('estrutura')}
            >
              <ListTree size={13} />
              Estrutura
            </button>
          </div>

          {abaLateral === 'estrutura' ? (
            <>
              <h2 className="sidebar-title">Elementos pré-textuais</h2>
              <ul className="outline-list">
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-capa')}
                    className="outline-item outline-pre"
                  >
                    Capa (externa)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-rosto')}
                    className="outline-item outline-pre"
                  >
                    Folha de Rosto (f. {folhaRostoNum})
                  </button>
                </li>
                {folhaFichaNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-ficha')}
                      className="outline-item outline-pre"
                    >
                      Ficha Catalográfica (f. {folhaFichaNum})
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-aprovacao')}
                    className="outline-item outline-pre"
                  >
                    Folha de Aprovação (f. {folhaAprovacaoNum})
                  </button>
                </li>
                {folhaErrataNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-errata')}
                      className="outline-item outline-pre"
                    >
                      Errata (f. {folhaErrataNum})
                    </button>
                  </li>
                )}
                {folhaDedicatoriaNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-dedicatoria')}
                      className="outline-item outline-pre"
                    >
                      Dedicatória (f. {folhaDedicatoriaNum})
                    </button>
                  </li>
                )}
                {folhaAgradecimentosNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-agradecimentos')}
                      className="outline-item outline-pre"
                    >
                      Agradecimentos (f. {folhaAgradecimentosNum})
                    </button>
                  </li>
                )}
                {folhaEpigrafeNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-epigrafe')}
                      className="outline-item outline-pre"
                    >
                      Epígrafe (f. {folhaEpigrafeNum})
                    </button>
                  </li>
                )}
                {folhaListaAbreviaturasNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-abreviaturas')}
                      className="outline-item outline-pre"
                    >
                      Lista de Abreviaturas e Siglas (f. {folhaListaAbreviaturasNum})
                    </button>
                  </li>
                )}
                {folhaListaSimbolosNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-simbolos')}
                      className="outline-item outline-pre"
                    >
                      Lista de Símbolos (f. {folhaListaSimbolosNum})
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-resumo')}
                    className="outline-item outline-pre"
                  >
                    Resumo (f. {folhaResumoNum})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-abstract')}
                    className="outline-item outline-pre"
                  >
                    Abstract (f. {folhaAbstractNum})
                  </button>
                </li>
                {folhaListaFigurasNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-figuras')}
                      className="outline-item outline-pre"
                    >
                      Lista de Figuras (f. {folhaListaFigurasNum})
                    </button>
                  </li>
                )}
                {folhaListaQuadrosNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-quadros')}
                      className="outline-item outline-pre"
                    >
                      Lista de Quadros (f. {folhaListaQuadrosNum})
                    </button>
                  </li>
                )}
                {folhaListaTabelasNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-tabelas')}
                      className="outline-item outline-pre"
                    >
                      Lista de Tabelas (f. {folhaListaTabelasNum})
                    </button>
                  </li>
                )}
                {folhaListaApendicesNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-apendices')}
                      className="outline-item outline-pre"
                    >
                      Lista de Apêndices (f. {folhaListaApendicesNum})
                    </button>
                  </li>
                )}
                {folhaListaAnexosNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lista-anexos')}
                      className="outline-item outline-pre"
                    >
                      Lista de Anexos (f. {folhaListaAnexosNum})
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-sumario')}
                    className="outline-item outline-pre"
                  >
                    Sumário (f. {folhaSumarioNum})
                  </button>
                </li>
                {dadosTrabalho.incluirLombada && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-lombada')}
                      className="outline-item outline-pre"
                    >
                      Lombada (referência)
                    </button>
                  </li>
                )}
              </ul>

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Elementos textuais</h2>

              {estruturaTextual.length === 0 ? (
                <p className="outline-empty">
                  Crie títulos com Seção 1, Seção 2, Seção 3 ou Seção 4 para montar o mapa do corpo do texto.
                </p>
              ) : (
                <ul className="outline-list">
                  {estruturaTextual.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => irParaSecao(item.pos)}
                        className={`outline-item ${
                          item.nivel === 2
                            ? 'outline-level-2'
                            : item.nivel === 3
                              ? 'outline-level-3'
                              : item.nivel === 4
                                ? 'outline-level-4'
                                : ''
                        }`}
                        title={item.texto}
                      >
                        {item.texto}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Elementos pós-textuais</h2>
              <ul className="outline-list">
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-referencias')}
                    className="outline-item outline-pos"
                  >
                    Referências (p. {folhaReferenciasInicialNum})
                  </button>
                </li>
                {folhaGlossarioNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-glossario')}
                      className="outline-item outline-pos"
                    >
                      Glossário (p. {folhaGlossarioNum})
                    </button>
                  </li>
                )}
                {apendicesComFolha.map((ap) => (
                  <li key={ap.elementId}>
                    <button
                      type="button"
                      onClick={() => irParaElementoId(ap.elementId)}
                      className="outline-item outline-pos"
                    >
                      Apêndice {ap.letra} (p. {ap.folha})
                    </button>
                  </li>
                ))}
                {anexosComFolha.map((ax) => (
                  <li key={ax.elementId}>
                    <button
                      type="button"
                      onClick={() => irParaElementoId(ax.elementId)}
                      className="outline-item outline-pos"
                    >
                      Anexo {ax.letra} (p. {ax.folha})
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="meta-form">
              <details className="meta-section" open>
              <summary className="meta-section-title">Identificação (Capa e Folha de Rosto)</summary>

              <div className="meta-field">
                <label className="meta-label" htmlFor="tipoTrabalho">
                  Tipo de trabalho
                </label>
                <select
                  id="tipoTrabalho"
                  className="meta-select"
                  value={dadosTrabalho.tipoTrabalho}
                  onChange={(e) =>
                    atualizarCampo('tipoTrabalho', e.target.value as TipoTrabalhoUfsm)
                  }
                >
                  <option value="Tese">Tese</option>
                  <option value="Dissertação">Dissertação</option>
                  <option value="Trabalho de Conclusão de Curso">
                    Trabalho de Conclusão de Curso
                  </option>
                  <option value="Relatório de Estágio">Relatório de Estágio</option>
                </select>
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="autor">
                  Nome completo do autor
                </label>
                <input
                  id="autor"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.autor}
                  onChange={(e) => atualizarCampo('autor', e.target.value)}
                  placeholder="Nome completo sem abreviaturas"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="titulo">
                  Título
                </label>
                <input
                  id="titulo"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.titulo}
                  onChange={(e) => atualizarCampo('titulo', e.target.value)}
                  placeholder="Título principal do trabalho"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="subtitulo">
                  Subtítulo (opcional)
                </label>
                <input
                  id="subtitulo"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.subtitulo}
                  onChange={(e) => atualizarCampo('subtitulo', e.target.value)}
                  placeholder="Complemento após dois-pontos"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="centroEnsino">
                  Centro de ensino / unidade
                </label>
                <input
                  id="centroEnsino"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.centroEnsino}
                  onChange={(e) => atualizarCampo('centroEnsino', e.target.value)}
                  placeholder="Ex.: Centro de Ciências Sociais e Humanas"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="programaOuCurso">
                  Programa de Pós-Graduação ou Curso
                </label>
                <input
                  id="programaOuCurso"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.programaOuCurso}
                  onChange={(e) => atualizarCampo('programaOuCurso', e.target.value)}
                  placeholder="Ex.: Administração"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="orientador">
                  Orientador(a)
                </label>
                <input
                  id="orientador"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.orientador}
                  onChange={(e) => atualizarCampo('orientador', e.target.value)}
                  placeholder="Ex.: Prof. Dr. Fulano de Tal"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="coorientador">
                  Coorientador(a) (opcional)
                </label>
                <input
                  id="coorientador"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.coorientador}
                  onChange={(e) => atualizarCampo('coorientador', e.target.value)}
                  placeholder="Se houver"
                />
              </div>

              <div className="meta-row-2">
                <div className="meta-field">
                  <label className="meta-label" htmlFor="local">
                    Local
                  </label>
                  <input
                    id="local"
                    type="text"
                    className="meta-input"
                    value={dadosTrabalho.local}
                    onChange={(e) => atualizarCampo('local', e.target.value)}
                  />
                </div>

                <div className="meta-field">
                  <label className="meta-label" htmlFor="ano">
                    Ano
                  </label>
                  <input
                    id="ano"
                    type="text"
                    className="meta-input"
                    value={dadosTrabalho.ano}
                    onChange={(e) => atualizarCampo('ano', e.target.value)}
                  />
                </div>
              </div>

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.bolsistaCapes}
                  onChange={(e) => atualizarCampo('bolsistaCapes', e.target.checked)}
                />
                Trabalho financiado pela CAPES (nota automática)
              </label>

              </details>

              <details className="meta-section">
              <summary className="meta-section-title">Folha de Aprovação</summary>

              <div className="meta-field">
                <label className="meta-label" htmlFor="dataAprovacao">
                  Data de aprovação
                </label>
                <input
                  id="dataAprovacao"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.dataAprovacao}
                  onChange={(e) => atualizarCampo('dataAprovacao', e.target.value)}
                  placeholder="Ex.: 15 de dezembro de 2026"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="banca1">
                  Membro da banca 1
                </label>
                <input
                  id="banca1"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.banca1}
                  onChange={(e) => atualizarCampo('banca1', e.target.value)}
                  placeholder="Nome completo, titulação (Instituição)"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="banca2">
                  Membro da banca 2
                </label>
                <input
                  id="banca2"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.banca2}
                  onChange={(e) => atualizarCampo('banca2', e.target.value)}
                  placeholder="Nome completo, titulação (Instituição)"
                />
              </div>

              </details>

              <details className="meta-section">
              <summary className="meta-section-title">Pré-textuais opcionais</summary>

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirErrata}
                  onChange={(e) => atualizarCampo('incluirErrata', e.target.checked)}
                />
                Incluir Errata (opcional)
              </label>

              {dadosTrabalho.incluirErrata && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="errataTexto">
                    Correções da errata (uma por linha)
                  </label>
                  <textarea
                    id="errataTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.errataTexto}
                    onChange={(e) => atualizarCampo('errataTexto', e.target.value)}
                    placeholder={'Ex.:\nFolha 12, linha 4: Onde se lê "admimistração" Leia-se "administração"'}
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirDedicatoria}
                  onChange={(e) => atualizarCampo('incluirDedicatoria', e.target.checked)}
                />
                Incluir Dedicatória (opcional)
              </label>

              {dadosTrabalho.incluirDedicatoria && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="dedicatoriaTexto">
                    Texto da dedicatória (sucinto)
                  </label>
                  <textarea
                    id="dedicatoriaTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.dedicatoriaTexto}
                    onChange={(e) => atualizarCampo('dedicatoriaTexto', e.target.value)}
                    placeholder="Ex.: Aos meus familiares e amigos..."
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirAgradecimentos}
                  onChange={(e) => atualizarCampo('incluirAgradecimentos', e.target.checked)}
                />
                Incluir Agradecimentos (opcional; obrigatório CAPES)
              </label>

              {dadosTrabalho.incluirAgradecimentos && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="agradecimentosTexto">
                    Texto de agradecimentos
                  </label>
                  <textarea
                    id="agradecimentosTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.agradecimentosTexto}
                    onChange={(e) => atualizarCampo('agradecimentosTexto', e.target.value)}
                    placeholder="Escreva seus agradecimentos (separe parágrafos com Enter)..."
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirEpigrafe}
                  onChange={(e) => atualizarCampo('incluirEpigrafe', e.target.checked)}
                />
                Incluir Epígrafe (opcional)
              </label>

              {dadosTrabalho.incluirEpigrafe && (
                <>
                  <div className="meta-field">
                    <label className="meta-label" htmlFor="epigrafeTexto">
                      Trecho ou citação da epígrafe
                    </label>
                    <textarea
                      id="epigrafeTexto"
                      className="meta-textarea"
                      value={dadosTrabalho.epigrafeTexto}
                      onChange={(e) => atualizarCampo('epigrafeTexto', e.target.value)}
                      placeholder="Trecho ou fragmento relacionado ao trabalho..."
                    />
                  </div>

                  <div className="meta-field">
                    <label className="meta-label" htmlFor="epigrafeAutoria">
                      Autoria e ano da epígrafe
                    </label>
                    <input
                      id="epigrafeAutoria"
                      type="text"
                      className="meta-input"
                      value={dadosTrabalho.epigrafeAutoria}
                      onChange={(e) => atualizarCampo('epigrafeAutoria', e.target.value)}
                      placeholder="Ex.: (AUTOR, 2020, p. 15)"
                    />
                  </div>
                </>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirListaAbreviaturas}
                  onChange={(e) => atualizarCampo('incluirListaAbreviaturas', e.target.checked)}
                />
                Incluir Lista de Abreviaturas e Siglas (opcional)
              </label>

              {dadosTrabalho.incluirListaAbreviaturas && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="abreviaturasTexto">
                    Abreviaturas e siglas (uma por linha)
                  </label>
                  <textarea
                    id="abreviaturasTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.abreviaturasTexto}
                    onChange={(e) => atualizarCampo('abreviaturasTexto', e.target.value)}
                    placeholder={'Ex.:\nABNT - Associação Brasileira de Normas Técnicas\nUFSM - Universidade Federal de Santa Maria'}
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirListaSimbolos}
                  onChange={(e) => atualizarCampo('incluirListaSimbolos', e.target.checked)}
                />
                Incluir Lista de Símbolos (opcional)
              </label>

              {dadosTrabalho.incluirListaSimbolos && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="simbolosTexto">
                    Símbolos e significados (um por linha)
                  </label>
                  <textarea
                    id="simbolosTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.simbolosTexto}
                    onChange={(e) => atualizarCampo('simbolosTexto', e.target.value)}
                    placeholder={'Ex.:\nα - Nível de significância\n∑ - Somatório'}
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirListaApendices}
                  onChange={(e) => atualizarCampo('incluirListaApendices', e.target.checked)}
                />
                Incluir Lista de Apêndices (opcional)
              </label>

              {dadosTrabalho.incluirListaApendices && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="listaApendicesTexto">
                    Apêndices listados (um por linha)
                  </label>
                  <textarea
                    id="listaApendicesTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.listaApendicesTexto}
                    onChange={(e) => atualizarCampo('listaApendicesTexto', e.target.value)}
                    placeholder={'Ex.:\nAPÊNDICE A - Roteiro de entrevista\nAPÊNDICE B - Termo de aceite'}
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirListaAnexos}
                  onChange={(e) => atualizarCampo('incluirListaAnexos', e.target.checked)}
                />
                Incluir Lista de Anexos (opcional)
              </label>

              {dadosTrabalho.incluirListaAnexos && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="listaAnexosTexto">
                    Anexos listados (um por linha)
                  </label>
                  <textarea
                    id="listaAnexosTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.listaAnexosTexto}
                    onChange={(e) => atualizarCampo('listaAnexosTexto', e.target.value)}
                    placeholder={'Ex.:\nANEXO A - Parecer do comitê de ética\nANEXO B - Regulamento institucional'}
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirLombada}
                  onChange={(e) => atualizarCampo('incluirLombada', e.target.checked)}
                />
                Incluir referência de Lombada (opcional)
              </label>

              {dadosTrabalho.incluirLombada && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="lombadaTituloCurto">
                    Título curto na lombada (opcional)
                  </label>
                  <input
                    id="lombadaTituloCurto"
                    type="text"
                    className="meta-input"
                    value={dadosTrabalho.lombadaTituloCurto}
                    onChange={(e) => atualizarCampo('lombadaTituloCurto', e.target.value)}
                    placeholder="Se vazio, usa o título principal"
                  />
                </div>
              )}

              </details>

              <details className="meta-section">
              <summary className="meta-section-title">Resumo e Abstract</summary>

              <div className="meta-field">
                <label className="meta-label" htmlFor="resumoTexto">
                  Resumo (parágrafo único - {palavrasResumo}/500 palavras)
                </label>
                <textarea
                  id="resumoTexto"
                  className="meta-textarea"
                  value={dadosTrabalho.resumoTexto}
                  onChange={(e) => atualizarCampo('resumoTexto', e.target.value)}
                  placeholder="Apresentação concisa de objetivo, método, resultados e conclusões..."
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="palavrasChave">
                  Palavras-chave (separadas por ponto)
                </label>
                <input
                  id="palavrasChave"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.palavrasChave}
                  onChange={(e) => atualizarCampo('palavrasChave', e.target.value)}
                  placeholder="Ex.: Administração. Organizações. Contingência."
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="tituloIngles">
                  Title (em inglês)
                </label>
                <input
                  id="tituloIngles"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.tituloIngles}
                  onChange={(e) => atualizarCampo('tituloIngles', e.target.value)}
                  placeholder="Título do trabalho em inglês"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="subtituloIngles">
                  Subtitle (opcional)
                </label>
                <input
                  id="subtituloIngles"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.subtituloIngles}
                  onChange={(e) => atualizarCampo('subtituloIngles', e.target.value)}
                  placeholder="Subtítulo em inglês"
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="abstractTexto">
                  Abstract (parágrafo único - {palavrasAbstract}/500 palavras)
                </label>
                <textarea
                  id="abstractTexto"
                  className="meta-textarea"
                  value={dadosTrabalho.abstractTexto}
                  onChange={(e) => atualizarCampo('abstractTexto', e.target.value)}
                  placeholder="English version of the abstract..."
                />
              </div>

              <div className="meta-field">
                <label className="meta-label" htmlFor="keywords">
                  Keywords (separadas por ponto)
                </label>
                <input
                  id="keywords"
                  type="text"
                  className="meta-input"
                  value={dadosTrabalho.keywords}
                  onChange={(e) => atualizarCampo('keywords', e.target.value)}
                  placeholder="Ex.: Administration. Organizations. Contingency."
                />
              </div>

              </details>

              <details className="meta-section">
              <summary className="meta-section-title">Elementos pós-textuais</summary>

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirGlossario}
                  onChange={(e) => atualizarCampo('incluirGlossario', e.target.checked)}
                />
                Incluir Glossário (opcional)
              </label>

              {dadosTrabalho.incluirGlossario && (
                <div className="meta-field">
                  <label className="meta-label" htmlFor="glossarioTexto">
                    Entradas do glossário (uma por linha)
                  </label>
                  <textarea
                    id="glossarioTexto"
                    className="meta-textarea"
                    value={dadosTrabalho.glossarioTexto}
                    onChange={(e) => atualizarCampo('glossarioTexto', e.target.value)}
                    placeholder="Ex.: Contingência: arranjo alternativo adotado..."
                  />
                </div>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirApendice}
                  onChange={(e) => atualizarCampo('incluirApendice', e.target.checked)}
                />
                Incluir Apêndice(s) (opcional)
              </label>

              {dadosTrabalho.incluirApendice && (
                <>
                  <div className="meta-field">
                    <label className="meta-label" htmlFor="apendiceTitulo">
                      Título do Apêndice A
                    </label>
                    <input
                      id="apendiceTitulo"
                      type="text"
                      className="meta-input"
                      value={dadosTrabalho.apendiceTitulo}
                      onChange={(e) => atualizarCampo('apendiceTitulo', e.target.value)}
                      placeholder="Ex.: ROTEIRO DE ENTREVISTA"
                    />
                  </div>

                  <div className="meta-field">
                    <label className="meta-label" htmlFor="apendiceTexto">
                      Conteúdo do Apêndice A
                    </label>
                    <textarea
                      id="apendiceTexto"
                      className="meta-textarea"
                      value={dadosTrabalho.apendiceTexto}
                      onChange={(e) => atualizarCampo('apendiceTexto', e.target.value)}
                      placeholder="Texto elaborado pelo próprio autor..."
                    />
                  </div>

                  {dadosTrabalho.apendicesExtras.map((extra, idx) => {
                    const letra = indiceParaLetra(idx + 1)
                    return (
                      <div
                        key={`extra-ap-${letra}`}
                        style={{
                          paddingTop: 8,
                          borderTop: '1px dashed #2c323b',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span className="meta-label" style={{ fontWeight: 600 }}>
                            Apêndice {letra}
                          </span>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                            onClick={() => removerApendiceExtra(idx)}
                          >
                            <Trash2 size={12} />
                            Remover
                          </button>
                        </div>

                        <div className="meta-field">
                          <label className="meta-label" htmlFor={`apendiceTitulo-${letra}`}>
                            Título do Apêndice {letra}
                          </label>
                          <input
                            id={`apendiceTitulo-${letra}`}
                            type="text"
                            className="meta-input"
                            value={extra.titulo}
                            onChange={(e) =>
                              atualizarApendiceExtra(idx, 'titulo', e.target.value)
                            }
                            placeholder={`Ex.: DOCUMENTO COMPLEMENTAR ${letra}`}
                          />
                        </div>

                        <div className="meta-field">
                          <label className="meta-label" htmlFor={`apendiceTexto-${letra}`}>
                            Conteúdo do Apêndice {letra}
                          </label>
                          <textarea
                            id={`apendiceTexto-${letra}`}
                            className="meta-textarea"
                            value={extra.texto}
                            onChange={(e) =>
                              atualizarApendiceExtra(idx, 'texto', e.target.value)
                            }
                            placeholder="Texto elaborado pelo próprio autor..."
                          />
                        </div>
                      </div>
                    )
                  })}

                  <button
                    type="button"
                    className="btn"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={adicionarApendiceExtra}
                  >
                    <Plus size={13} />
                    Adicionar Apêndice {indiceParaLetra(dadosTrabalho.apendicesExtras.length + 1)}
                  </button>
                </>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirAnexo}
                  onChange={(e) => atualizarCampo('incluirAnexo', e.target.checked)}
                />
                Incluir Anexo(s) (opcional)
              </label>

              {dadosTrabalho.incluirAnexo && (
                <>
                  <div className="meta-field">
                    <label className="meta-label" htmlFor="anexoTitulo">
                      Título do Anexo A
                    </label>
                    <input
                      id="anexoTitulo"
                      type="text"
                      className="meta-input"
                      value={dadosTrabalho.anexoTitulo}
                      onChange={(e) => atualizarCampo('anexoTitulo', e.target.value)}
                      placeholder="Ex.: TERMO DE CONSENTIMENTO"
                    />
                  </div>

                  <div className="meta-field">
                    <label className="meta-label" htmlFor="anexoTexto">
                      Conteúdo do Anexo A
                    </label>
                    <textarea
                      id="anexoTexto"
                      className="meta-textarea"
                      value={dadosTrabalho.anexoTexto}
                      onChange={(e) => atualizarCampo('anexoTexto', e.target.value)}
                      placeholder="Documento ou texto complementar não elaborado pelo autor..."
                    />
                  </div>

                  {dadosTrabalho.anexosExtras.map((extra, idx) => {
                    const letra = indiceParaLetra(idx + 1)
                    return (
                      <div
                        key={`extra-ax-${letra}`}
                        style={{
                          paddingTop: 8,
                          borderTop: '1px dashed #2c323b',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span className="meta-label" style={{ fontWeight: 600 }}>
                            Anexo {letra}
                          </span>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                            onClick={() => removerAnexoExtra(idx)}
                          >
                            <Trash2 size={12} />
                            Remover
                          </button>
                        </div>

                        <div className="meta-field">
                          <label className="meta-label" htmlFor={`anexoTitulo-${letra}`}>
                            Título do Anexo {letra}
                          </label>
                          <input
                            id={`anexoTitulo-${letra}`}
                            type="text"
                            className="meta-input"
                            value={extra.titulo}
                            onChange={(e) =>
                              atualizarAnexoExtra(idx, 'titulo', e.target.value)
                            }
                            placeholder={`Ex.: DOCUMENTO EXTERNO ${letra}`}
                          />
                        </div>

                        <div className="meta-field">
                          <label className="meta-label" htmlFor={`anexoTexto-${letra}`}>
                            Conteúdo do Anexo {letra}
                          </label>
                          <textarea
                            id={`anexoTexto-${letra}`}
                            className="meta-textarea"
                            value={extra.texto}
                            onChange={(e) =>
                              atualizarAnexoExtra(idx, 'texto', e.target.value)
                            }
                            placeholder="Documento ou texto complementar não elaborado pelo autor..."
                          />
                        </div>
                      </div>
                    )
                  })}

                  <button
                    type="button"
                    className="btn"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={adicionarAnexoExtra}
                  >
                    <Plus size={13} />
                    Adicionar Anexo {indiceParaLetra(dadosTrabalho.anexosExtras.length + 1)}
                  </button>
                </>
              )}
              </details>
            </div>
          )}
        </aside>

        {painelLateralAberto && (
          <div
            className="sidebar-scrim"
            aria-hidden="true"
            onClick={() => setPainelLateralAberto(false)}
          />
        )}

        <div className="sheet-wrapper">
          <div className="view-switch" role="tablist" aria-label="Modo de visualização">
            <button
              type="button"
              role="tab"
              aria-selected={modoVisualizacao === 'escrever'}
              className={`view-tab ${modoVisualizacao === 'escrever' ? 'is-active' : ''}`}
              onClick={() => setModoVisualizacao('escrever')}
            >
              <PenLine size={15} />
              Escrever
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modoVisualizacao === 'referencias'}
              className={`view-tab ${modoVisualizacao === 'referencias' ? 'is-active' : ''}`}
              onClick={() => setModoVisualizacao('referencias')}
            >
              <Library size={15} />
              Referências
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modoVisualizacao === 'folhas'}
              className={`view-tab ${modoVisualizacao === 'folhas' ? 'is-active' : ''}`}
              onClick={() => setModoVisualizacao('folhas')}
            >
              <Files size={15} />
              Folhas A4
              <span className="view-tab-count">{totalFolhasDocumento}</span>
            </button>
          </div>

          <div className={`pages-stack ${modoVisualizacao === 'folhas' ? '' : 'view-hidden'}`}>
            {/* 1. CAPA */}
            <article id="folha-capa" className="a4-page pre-sheet" style={{ fontFamily: fonteAtual }}>
              <div className="capa-cabecalho">
                <div>UNIVERSIDADE FEDERAL DE SANTA MARIA</div>
                <div>{dadosTrabalho.centroEnsino.trim() || '[NOME DO CENTRO DE ENSINO]'}</div>
                <div>
                  {dadosTrabalho.programaOuCurso.trim()
                    ? `PROGRAMA DE PÓS-GRADUAÇÃO EM ${dadosTrabalho.programaOuCurso.trim()}`
                    : '[NOME DO PROGRAMA OU CURSO]'}
                </div>
              </div>

              <div className="capa-autor">
                {dadosTrabalho.autor.trim() || (
                  <span className="fr-aviso">Nome completo do autor</span>
                )}
              </div>

              <div className="capa-bloco-titulo">
                <p className="fr-titulo">
                  {dadosTrabalho.titulo.trim() || <span className="fr-aviso">TÍTULO DO TRABALHO</span>}
                  {dadosTrabalho.subtitulo.trim() && (
                    <span className="fr-subtitulo">: {dadosTrabalho.subtitulo.trim()}</span>
                  )}
                </p>
              </div>

              <div className="capa-rodape">
                <div>{dadosTrabalho.local.trim() || 'Santa Maria, RS'}</div>
                <div>{dadosTrabalho.ano.trim() || '2026'}</div>
              </div>

              <span className="page-badge">Capa (externa - não contada)</span>
            </article>

            {/* 2. FOLHA DE ROSTO */}
            <article id="folha-rosto" className="a4-page pre-sheet" style={{ fontFamily: fonteAtual }}>
              <div className="fr-autor">
                {dadosTrabalho.autor.trim() || (
                  <span className="fr-aviso">Nome completo do autor</span>
                )}
              </div>

              <div className="fr-bloco-titulo">
                <p className="fr-titulo">
                  {dadosTrabalho.titulo.trim() || <span className="fr-aviso">TÍTULO DO TRABALHO</span>}
                  {dadosTrabalho.subtitulo.trim() && (
                    <span className="fr-subtitulo">: {dadosTrabalho.subtitulo.trim()}</span>
                  )}
                </p>
              </div>

              <div className="fr-nota-orientacao">
                <p className="fr-nota">{montarNotaApresentacao(dadosTrabalho)}</p>

                <div className="fr-orientacao">
                  <div>
                    Orientador(a):{' '}
                    {dadosTrabalho.orientador.trim() || (
                      <span className="fr-aviso">[Nome completo do orientador]</span>
                    )}
                  </div>
                  {dadosTrabalho.coorientador.trim() && (
                    <div>Coorientador(a): {dadosTrabalho.coorientador.trim()}</div>
                  )}
                </div>
              </div>

              <div className="fr-rodape">
                <div>{dadosTrabalho.local.trim() || 'Santa Maria, RS'}</div>
                <div>{dadosTrabalho.ano.trim() || '2026'}</div>
              </div>

              <span className="page-badge">Folha {folhaRostoNum} (pré-textual - sem número)</span>
            </article>

            {/* 3. FICHA CATALOGRÁFICA */}
            {exigeFichaCatalografica && folhaFichaNum !== null && (
              <article id="folha-ficha" className="a4-page pre-sheet" style={{ fontFamily: fonteAtual }}>
                {dadosTrabalho.bolsistaCapes ? (
                  <div className="fc-fomento">
                    <p style={{ margin: '0 0 8pt' }}>
                      O presente trabalho foi realizado com apoio da Coordenação de Aperfeiçoamento de
                      Pessoal de Nível Superior - Brasil (CAPES) - Código de Financiamento 001
                    </p>
                    <p style={{ margin: 0 }}>
                      This study was financed in part by the Coordenação de Aperfeiçoamento de Pessoal de
                      Nível Superior - Brasil (CAPES) - Finance Code 001
                    </p>
                  </div>
                ) : (
                  <div />
                )}

                <div>
                  <div className="fc-caixa">
                    <div>{formatarAutorFicha(dadosTrabalho.autor)}</div>
                    <div style={{ paddingLeft: '16pt', marginTop: '4pt' }}>
                      {dadosTrabalho.titulo.trim() || 'Título do trabalho'}
                      {dadosTrabalho.subtitulo.trim() ? `: ${dadosTrabalho.subtitulo.trim()}` : ''} /{' '}
                      {dadosTrabalho.autor.trim() || 'Nome do autor'}. - {dadosTrabalho.ano.trim() || '2026'}.
                    </div>
                    <div style={{ paddingLeft: '16pt', marginTop: '4pt' }}>
                      {totalFolhasDocumento} f. ; 30 cm
                    </div>
                    <div style={{ paddingLeft: '16pt', marginTop: '8pt' }}>
                      Orientador: {dadosTrabalho.orientador.trim() || 'Nome do orientador'}
                    </div>
                    <div style={{ paddingLeft: '16pt', marginTop: '4pt' }}>
                      {dadosTrabalho.tipoTrabalho} (
                      {dadosTrabalho.tipoTrabalho === 'Tese' ? 'doutorado' : 'mestrado'}) - Universidade
                      Federal de Santa Maria,{' '}
                      {dadosTrabalho.centroEnsino.trim() || 'Centro de Ensino'},{' '}
                      {dadosTrabalho.programaOuCurso.trim() || 'Programa de Pós-Graduação'}, RS,{' '}
                      {dadosTrabalho.ano.trim() || '2026'}.
                    </div>
                  </div>

                  <p className="fc-declaracao">
                    Espaço reservado para incorporação do PDF oficial gerado no Sistema de Geração
                    Automática de Ficha Catalográfica da Biblioteca Central da UFSM.
                  </p>
                </div>

                <span className="page-badge">Folha {folhaFichaNum} (pré-textual - sem número)</span>
              </article>
            )}

            {/* 4. FOLHA DE APROVAÇÃO */}
            <article id="folha-aprovacao" className="a4-page pre-sheet" style={{ fontFamily: fonteAtual }}>
              <div className="fr-autor" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                {dadosTrabalho.autor.trim() || <span className="fr-aviso">NOME COMPLETO DO AUTOR</span>}
              </div>

              <div className="fr-bloco-titulo" style={{ margin: '24pt 0' }}>
                <p className="fr-titulo">
                  {dadosTrabalho.titulo.trim() || <span className="fr-aviso">TÍTULO DO TRABALHO</span>}
                  {dadosTrabalho.subtitulo.trim() && (
                    <span className="fr-subtitulo">: {dadosTrabalho.subtitulo.trim()}</span>
                  )}
                </p>
              </div>

              <p className="fr-nota">{montarNotaApresentacao(dadosTrabalho)}</p>

              <div style={{ textAlign: 'center', fontWeight: 700, marginTop: '16pt' }}>
                Aprovada em {dadosTrabalho.dataAprovacao.trim() || '[dia] de [mês] de [ano]'}:
              </div>

              <div className="fa-banca">
                <div className="fa-membro">
                  <div className="fa-linha" />
                  <div>
                    {dadosTrabalho.orientador.trim() || 'Nome completo, titulação (UFSM)'}
                  </div>
                  <div style={{ fontWeight: 400 }}>(Presidente/Orientador)</div>
                </div>

                <div className="fa-membro">
                  <div className="fa-linha" />
                  <div>
                    {dadosTrabalho.banca1.trim() || 'Nome completo, titulação (Instituição)'}
                  </div>
                </div>

                <div className="fa-membro">
                  <div className="fa-linha" />
                  <div>
                    {dadosTrabalho.banca2.trim() || 'Nome completo, titulação (Instituição)'}
                  </div>
                </div>
              </div>

              <div className="fr-rodape">
                <div>{dadosTrabalho.local.trim() || 'Santa Maria, RS'}</div>
                <div>{dadosTrabalho.ano.trim() || '2026'}</div>
              </div>

              <span className="page-badge">
                Folha {folhaAprovacaoNum} (pré-textual - sem número)
              </span>
            </article>

            {/* ERRATA (OPCIONAL) */}
            {dadosTrabalho.incluirErrata && folhaErrataNum !== null && (
              <article id="folha-errata" className="a4-page" style={{ fontFamily: fonteAtual }}>
                <h2 className="resumo-titulo-secao">ERRATA</h2>

                <p style={{ margin: '0 0 18pt', lineHeight: 1.5, textAlign: 'left' }}>
                  {formatarAutorFicha(dadosTrabalho.autor)}.{' '}
                  <strong>{dadosTrabalho.titulo.trim() || 'Título do trabalho'}</strong>
                  {dadosTrabalho.subtitulo.trim() ? `: ${dadosTrabalho.subtitulo.trim()}` : ''}.{' '}
                  {dadosTrabalho.ano.trim() || '2026'}. {totalFolhasDocumento} f.{' '}
                  {montarNotaApresentacao(dadosTrabalho)}
                </p>

                {linhasErrata.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha as linhas de correção da errata na aba Dados à esquerda.
                  </p>
                ) : (
                  <ul className="lista-itens">
                    {linhasErrata.map((linha, idx) => (
                      <li key={idx} style={{ textAlign: 'left' }}>
                        {linha}
                      </li>
                    ))}
                  </ul>
                )}

                <span className="page-badge">
                  Folha {folhaErrataNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* 5. DEDICATÓRIA */}
            {dadosTrabalho.incluirDedicatoria && folhaDedicatoriaNum !== null && (
              <article
                id="folha-dedicatoria"
                className="a4-page dedicatoria-sheet"
                style={{ fontFamily: fonteAtual }}
              >
                <p className="dedicatoria-texto">
                  {dadosTrabalho.dedicatoriaTexto.trim() || (
                    <span className="fr-aviso">
                      Escreva sua dedicatória sucinta na aba Dados à esquerda.
                    </span>
                  )}
                </p>
                <span className="page-badge">
                  Folha {folhaDedicatoriaNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* 6. AGRADECIMENTOS */}
            {dadosTrabalho.incluirAgradecimentos && folhaAgradecimentosNum !== null && (
              <article
                id="folha-agradecimentos"
                className="a4-page agradecimentos-corpo"
                style={{ fontFamily: fonteAtual }}
              >
                <h2 className="resumo-titulo-secao">AGRADECIMENTOS</h2>

                {paragrafosAgradecimentos.length === 0 ? (
                  <p>
                    <span className="fr-aviso">
                      Escreva o texto de agradecimentos na aba Dados à esquerda.
                    </span>
                  </p>
                ) : (
                  paragrafosAgradecimentos.map((paragrafo, idx) => <p key={idx}>{paragrafo}</p>)
                )}

                <span className="page-badge">
                  Folha {folhaAgradecimentosNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* 7. EPÍGRAFE */}
            {dadosTrabalho.incluirEpigrafe && folhaEpigrafeNum !== null && (
              <article
                id="folha-epigrafe"
                className="a4-page epigrafe-sheet"
                style={{ fontFamily: fonteAtual }}
              >
                <div>
                  <p className="epigrafe-bloco">
                    {dadosTrabalho.epigrafeTexto.trim() || (
                      <span className="fr-aviso">
                        Escreva o trecho ou citação da epígrafe na aba Dados à esquerda.
                      </span>
                    )}
                  </p>
                  {dadosTrabalho.epigrafeAutoria.trim() && (
                    <div className="epigrafe-autoria">{dadosTrabalho.epigrafeAutoria.trim()}</div>
                  )}
                </div>

                <span className="page-badge">
                  Folha {folhaEpigrafeNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* LISTA DE ABREVIATURAS E SIGLAS (OPCIONAL) */}
            {dadosTrabalho.incluirListaAbreviaturas && folhaListaAbreviaturasNum !== null && (
              <article
                id="folha-lista-abreviaturas"
                className="a4-page"
                style={{ fontFamily: fonteAtual }}
              >
                <h2 className="resumo-titulo-secao">LISTA DE ABREVIATURAS E SIGLAS</h2>

                {entradasAbreviaturas.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha as abreviaturas e siglas na aba Dados à esquerda (uma por linha).
                  </p>
                ) : (
                  <ul className="lista-itens">
                    {entradasAbreviaturas.map((entrada, idx) => (
                      <li key={idx} style={{ textAlign: 'left' }}>
                        {entrada}
                      </li>
                    ))}
                  </ul>
                )}

                <span className="page-badge">
                  Folha {folhaListaAbreviaturasNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* LISTA DE SÍMBOLOS (OPCIONAL) */}
            {dadosTrabalho.incluirListaSimbolos && folhaListaSimbolosNum !== null && (
              <article
                id="folha-lista-simbolos"
                className="a4-page"
                style={{ fontFamily: fonteAtual }}
              >
                <h2 className="resumo-titulo-secao">LISTA DE SÍMBOLOS</h2>

                {entradasSimbolos.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha os símbolos e seus significados na aba Dados à esquerda (um por linha).
                  </p>
                ) : (
                  <ul className="lista-itens">
                    {entradasSimbolos.map((entrada, idx) => (
                      <li key={idx} style={{ textAlign: 'left' }}>
                        {entrada}
                      </li>
                    ))}
                  </ul>
                )}

                <span className="page-badge">
                  Folha {folhaListaSimbolosNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* 8. RESUMO */}
            <article id="folha-resumo" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">RESUMO</h2>

              <div className="resumo-cabecalho-obra">
                <div style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                  {dadosTrabalho.titulo.trim() || 'TÍTULO DO TRABALHO'}
                  {dadosTrabalho.subtitulo.trim() && (
                    <span style={{ fontWeight: 400 }}>: {dadosTrabalho.subtitulo.trim()}</span>
                  )}
                </div>
                <div style={{ marginTop: '14pt' }}>
                  AUTOR(A): {dadosTrabalho.autor.trim() || 'Incluir nome'}
                </div>
                <div>
                  ORIENTADOR(A): {dadosTrabalho.orientador.trim() || 'Incluir nome'}
                </div>
              </div>

              <p className="resumo-corpo">
                {dadosTrabalho.resumoTexto.trim() || (
                  <span className="fr-aviso">
                    Preencha o texto do resumo em parágrafo único (150 a 500 palavras) na aba Dados à
                    esquerda.
                  </span>
                )}
              </p>

              <p className="resumo-palavras">
                <strong>Palavras-chave:</strong>{' '}
                {dadosTrabalho.palavrasChave.trim() || 'Palavra 1. Palavra 2. Palavra 3.'}
              </p>

              <span className="page-badge">
                Folha {folhaResumoNum} (pré-textual - sem número)
              </span>
            </article>

            {/* 9. ABSTRACT */}
            <article id="folha-abstract" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">ABSTRACT</h2>

              <div className="resumo-cabecalho-obra">
                <div style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                  {dadosTrabalho.tituloIngles.trim() || 'TITLE OF THE WORK'}
                  {dadosTrabalho.subtituloIngles.trim() && (
                    <span style={{ fontWeight: 400 }}>: {dadosTrabalho.subtituloIngles.trim()}</span>
                  )}
                </div>
                <div style={{ marginTop: '14pt' }}>
                  AUTHOR: {dadosTrabalho.autor.trim() || 'Include name'}
                </div>
                <div>
                  ADVISOR: {dadosTrabalho.orientador.trim() || 'Include name'}
                </div>
              </div>

              <p className="resumo-corpo">
                {dadosTrabalho.abstractTexto.trim() || (
                  <span className="fr-aviso">
                    Fill in the English abstract in a single paragraph (150 to 500 words) in the Dados
                    tab on the left.
                  </span>
                )}
              </p>

              <p className="resumo-palavras">
                <strong>Keywords:</strong>{' '}
                {dadosTrabalho.keywords.trim() || 'Keyword 1. Keyword 2. Keyword 3.'}
              </p>

              <span className="page-badge">
                Folha {folhaAbstractNum} (pré-textual - sem número)
              </span>
            </article>

            {/* 10. LISTA DE FIGURAS (SOMENTE QUANDO HÁ FIGURAS) */}
            {mostrarListaFiguras && folhaListaFigurasNum !== null && (
              <article id="folha-lista-figuras" className="a4-page" style={{ fontFamily: fonteAtual }}>
                <h2 className="resumo-titulo-secao">LISTA DE FIGURAS</h2>

                <ul className="lista-itens">
                  {listaFiguras.map((item) => (
                    <li key={item.id} className="lista-linha">
                      <span>
                        {item.rotulo} - {item.titulo}
                      </span>
                      <span className="lista-pontilhado" />
                      <span>{item.folha}</span>
                    </li>
                  ))}
                </ul>

                <span className="page-badge">
                  Folha {folhaListaFigurasNum} (pré-textual - sem número)
                </span>
              </article>
            )}

            {/* 11. LISTA DE QUADROS (SOMENTE QUANDO HÁ QUADROS) */}
            {mostrarListaQuadros && folhaListaQuadrosNum !== null && (
              <article id="folha-lista-quadros" className="a4-page" style={{ fontFamily: fonteAtual }}>
                <h2 className="resumo-titulo-secao">LISTA DE QUADROS</h2>

                <ul className="lista-itens">
                  {listaQuadros.map((item) => (
                    <li key={item.id} className="lista-linha">
                      <span>
                        {item.rotulo} - {item.titulo}
                      </span>
                      <span className="lista-pontilhado" />
                      <span>{item.folha}</span>
                    </li>
                  ))}
                </ul>

                <span className="page-badge">
                  Folha {folhaListaQuadrosNum} (pré-textual - sem número)
                </span>
              </article>
            )}

            {/* 12. LISTA DE TABELAS (SOMENTE QUANDO HÁ TABELAS) */}
            {mostrarListaTabelas && folhaListaTabelasNum !== null && (
              <article id="folha-lista-tabelas" className="a4-page" style={{ fontFamily: fonteAtual }}>
                <h2 className="resumo-titulo-secao">LISTA DE TABELAS</h2>

                <ul className="lista-itens">
                  {listaTabelas.map((item) => (
                    <li key={item.id} className="lista-linha">
                      <span>
                        {item.rotulo} - {item.titulo}
                      </span>
                      <span className="lista-pontilhado" />
                      <span>{item.folha}</span>
                    </li>
                  ))}
                </ul>

                <span className="page-badge">
                  Folha {folhaListaTabelasNum} (pré-textual - sem número)
                </span>
              </article>
            )}

            {/* LISTA DE APÊNDICES (OPCIONAL) */}
            {dadosTrabalho.incluirListaApendices && folhaListaApendicesNum !== null && (
              <article
                id="folha-lista-apendices"
                className="a4-page"
                style={{ fontFamily: fonteAtual }}
              >
                <h2 className="resumo-titulo-secao">LISTA DE APÊNDICES</h2>

                {entradasListaApendices.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha os apêndices na aba Dados à esquerda (um por linha).
                  </p>
                ) : (
                  <ul className="lista-itens">
                    {entradasListaApendices.map((entrada, idx) => (
                      <li key={idx} style={{ textAlign: 'left' }}>
                        {entrada}
                      </li>
                    ))}
                  </ul>
                )}

                <span className="page-badge">
                  Folha {folhaListaApendicesNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* LISTA DE ANEXOS (OPCIONAL) */}
            {dadosTrabalho.incluirListaAnexos && folhaListaAnexosNum !== null && (
              <article
                id="folha-lista-anexos"
                className="a4-page"
                style={{ fontFamily: fonteAtual }}
              >
                <h2 className="resumo-titulo-secao">LISTA DE ANEXOS</h2>

                {entradasListaAnexos.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha os anexos na aba Dados à esquerda (um por linha).
                  </p>
                ) : (
                  <ul className="lista-itens">
                    {entradasListaAnexos.map((entrada, idx) => (
                      <li key={idx} style={{ textAlign: 'left' }}>
                        {entrada}
                      </li>
                    ))}
                  </ul>
                )}

                <span className="page-badge">
                  Folha {folhaListaAnexosNum} (pré-textual opcional - sem número)
                </span>
              </article>
            )}

            {/* 13. SUMÁRIO */}
            <article id="folha-sumario" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">SUMÁRIO</h2>

              {entradasSumario.length === 0 ? (
                <p className="lista-vazia-aviso">
                  Nenhuma seção criada no corpo do texto ainda. Use Seção 1, Seção 2, Seção 3 ou Seção 4 para
                  preencher o sumário automaticamente.
                </p>
              ) : (
                <ul className="sumario-lista">
                  {entradasSumario.map((item) => (
                    <li
                      key={item.id}
                      className="sumario-item"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        if (item.pos !== undefined) {
                          irParaSecao(item.pos)
                        } else if (item.alvoId) {
                          irParaElementoId(item.alvoId)
                        }
                      }}
                    >
                      <span
                        className={
                          item.nivel === 1
                            ? 'sumario-titulo-1'
                            : item.nivel === 2
                              ? 'sumario-titulo-2'
                              : item.nivel === 3
                                ? 'sumario-titulo-3'
                                : 'sumario-titulo-4'
                        }
                      >
                        {item.texto}
                      </span>
                      <span className="lista-pontilhado" />
                      <span>{item.folha}</span>
                    </li>
                  ))}
                </ul>
              )}

              <span className="page-badge">
                Folha {folhaSumarioNum} (pré-textual - sem número)
              </span>
            </article>

            {/* LOMBADA (REFERÊNCIA DE ENCADERNAÇÃO OPCIONAL) */}
            {dadosTrabalho.incluirLombada && (
              <article
                id="folha-lombada"
                className="a4-page pre-sheet"
                style={{ fontFamily: fonteAtual }}
              >
                <div style={{ textAlign: 'center', fontWeight: 700, textTransform: 'uppercase' }}>
                  {dadosTrabalho.autor.trim() || 'NOME COMPLETO DO AUTOR'}
                </div>

                <div
                  style={{
                    writingMode: 'vertical-rl',
                    transform: 'rotate(180deg)',
                    margin: '0 auto',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    maxHeight: '16cm',
                    textAlign: 'center',
                  }}
                >
                  {(dadosTrabalho.lombadaTituloCurto.trim() || dadosTrabalho.titulo.trim() || 'TÍTULO DO TRABALHO') +
                    (dadosTrabalho.subtitulo.trim() && !dadosTrabalho.lombadaTituloCurto.trim()
                      ? `: ${dadosTrabalho.subtitulo.trim()}`
                      : '')}
                </div>

                <div style={{ textAlign: 'center', fontWeight: 700 }}>
                  {dadosTrabalho.ano.trim() || '2026'}
                </div>

                <span className="page-badge">Lombada (referência - não contada)</span>
              </article>
            )}

            {/* 14. FOLHAS DOS ELEMENTOS TEXTUAIS */}
            {paginasTextuais.map((paginaDados, indice) => {
              const numeroFolhaReal = folhasPreTextuaisContadas + indice + 1
              const orientacaoAtual = orientacaoPorFolha[numeroFolhaReal] || 'retrato'

              return (
                <article
                  key={numeroFolhaReal}
                  className={`a4-page ${orientacaoAtual === 'paisagem' ? 'is-paisagem' : ''}`}
                  style={{
                    fontFamily: fonteAtual,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: paginaDados.rodape.length > 0 ? 'space-between' : 'flex-start',
                  }}
                >
                  <button
                    type="button"
                    className="page-orientation-toggle"
                    title="Alternar orientação desta página entre Retrato e Paisagem"
                    onClick={() => alternarOrientacaoFolha(numeroFolhaReal)}
                  >
                    <RotateCw size={11} />
                    {orientacaoAtual === 'paisagem' ? 'Paisagem' : 'Retrato'}
                  </button>
                  <span className="page-number">{numeroFolhaReal}</span>

                  <div
                    className="page-content-flow"
                    dangerouslySetInnerHTML={{ __html: paginaDados.corpo.join('') }}
                  />

                  {paginaDados.rodape.length > 0 && (
                    <div
                      className="page-content-flow"
                      style={{ marginTop: '18pt' }}
                      dangerouslySetInnerHTML={{ __html: paginaDados.rodape.join('') }}
                    />
                  )}

                  <span className="page-badge">
                    Folha {numeroFolhaReal} ({orientacaoAtual})
                  </span>
                </article>
              )
            })}

            {/* 15. PÓS-TEXTUAL 1: REFERÊNCIAS PAGINADAS */}
            {paginasReferencias.map((blocosRefPagina, idxRef) => {
              const numeroFolhaRef = folhaReferenciasInicialNum + idxRef
              return (
                <article
                  key={`ref-page-${numeroFolhaRef}`}
                  id={idxRef === 0 ? 'folha-referencias' : undefined}
                  className="a4-page"
                  style={{ fontFamily: fonteAtual }}
                >
                  <span className="page-number">{numeroFolhaRef}</span>
                  {idxRef === 0 && <h2 className="resumo-titulo-secao">REFERÊNCIAS</h2>}

                  {blocosRefPagina.length === 0 ? (
                    <p className="lista-vazia-aviso">
                      Edite ou cole suas referências no painel de Referências abaixo. Você pode
                      selecionar trechos e usar o botão Negrito para destacar títulos ou periódicos.
                    </p>
                  ) : (
                    <div
                      className="referencias-lista"
                      dangerouslySetInnerHTML={{ __html: blocosRefPagina.join('') }}
                    />
                  )}

                  <span className="page-badge">Folha {numeroFolhaRef} (pós-textual)</span>
                </article>
              )
            })}

            {/* 16. PÓS-TEXTUAL 2: GLOSSÁRIO */}
            {dadosTrabalho.incluirGlossario && folhaGlossarioNum !== null && (
              <article
                id="folha-glossario"
                className="a4-page"
                style={{ fontFamily: fonteAtual }}
              >
                <span className="page-number">{folhaGlossarioNum}</span>
                <h2 className="resumo-titulo-secao">GLOSSÁRIO</h2>

                {entradasGlossario.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Adicione os termos e definições do glossário na aba Dados à esquerda.
                  </p>
                ) : (
                  <div className="glossario-lista">
                    {entradasGlossario.map((entrada, idx) => (
                      <p key={idx} className="glossario-item">
                        {entrada}
                      </p>
                    ))}
                  </div>
                )}

                <span className="page-badge">Folha {folhaGlossarioNum} (pós-textual opcional)</span>
              </article>
            )}

            {/* 17. PÓS-TEXTUAL 3: APÊNDICES */}
            {apendicesComFolha.map((ap) => (
              <article
                key={ap.elementId}
                id={ap.elementId}
                className="a4-page pos-texto-justificado"
                style={{ fontFamily: fonteAtual }}
              >
                <span className="page-number">{ap.folha}</span>
                <h2 className="pos-titulo-numerado">{ap.tituloFormatado}</h2>

                {ap.paragrafos.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha o conteúdo do Apêndice {ap.letra} na aba Dados à esquerda.
                  </p>
                ) : (
                  ap.paragrafos.map((p, idx) => <p key={idx}>{p}</p>)
                )}

                <span className="page-badge">Folha {ap.folha} (pós-textual opcional)</span>
              </article>
            ))}

            {/* 18. PÓS-TEXTUAL 4: ANEXOS */}
            {anexosComFolha.map((ax) => (
              <article
                key={ax.elementId}
                id={ax.elementId}
                className="a4-page pos-texto-justificado"
                style={{ fontFamily: fonteAtual }}
              >
                <span className="page-number">{ax.folha}</span>
                <h2 className="pos-titulo-numerado">{ax.tituloFormatado}</h2>

                {ax.paragrafos.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha o conteúdo do Anexo {ax.letra} na aba Dados à esquerda.
                  </p>
                ) : (
                  ax.paragrafos.map((p, idx) => <p key={idx}>{p}</p>)
                )}

                <span className="page-badge">Folha {ax.folha} (pós-textual opcional)</span>
              </article>
            ))}
          </div>

          <section
            className={`editor-source-panel ${modoVisualizacao === 'escrever' ? '' : 'view-hidden'}`}
          >
            <h2 className="editor-source-title">
              Corpo do texto. A paginação das folhas A4 é atualizada automaticamente.
            </h2>

            <div className="table-word-bar">
              <span className="table-word-label">Tabela ativa:</span>
              <button
                type="button"
                className="btn"
                onClick={() => ajustarTabelaAtiva('add-row')}
              >
                <Rows size={14} />
                <Plus size={13} />
                Linha
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => ajustarTabelaAtiva('del-row')}
              >
                <Rows size={14} />
                <Trash2 size={13} />
                Linha
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => ajustarTabelaAtiva('add-col')}
              >
                <Columns size={14} />
                <Plus size={13} />
                Coluna
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => ajustarTabelaAtiva('del-col')}
              >
                <Columns size={14} />
                <Trash2 size={13} />
                Coluna
              </button>
            </div>

            <EditorContent editor={editor} />
          </section>

          <section
            className={`editor-source-panel ${modoVisualizacao === 'referencias' ? '' : 'view-hidden'}`}
          >
            <h2 className="editor-source-title">
              Referências. Cada parágrafo é uma referência; use negrito nos destaques do MDT.
            </h2>
            <EditorContent editor={editorReferencias} />
          </section>
        </div>
      </main>

      <footer className="status-bar">
        <span>
          {totalFolhasDocumento} folha(s) contada(s) · numeração visível a partir da Introdução (p.{' '}
          {folhasPreTextuaisContadas + 1})
        </span>
        <span className="status-bar-end">{statusSalvo}</span>
      </footer>
    </div>
  )
}

export default App