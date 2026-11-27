import { useEffect, useRef, useState } from 'react'
import { Mark, Node as TiptapNode } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import {
  BookOpen,
  Bold,
  BookMarked,
  Columns,
  Download,
  FileDown,
  FileText,
  FolderOpen,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  LayoutGrid,
  ListTree,
  Plus,
  Quote,
  RotateCw,
  Rows,
  Table as TableIcon,
  Trash2,
  Type,
} from 'lucide-react'

const STORAGE_KEY = 'editor_mdt_ufsm_rascunho_v1'
const REF_STORAGE_KEY = 'editor_mdt_ufsm_referencias_v1'
const META_STORAGE_KEY = 'editor_mdt_ufsm_metadados_v1'
const ORIENTACAO_STORAGE_KEY = 'editor_mdt_ufsm_orientacao_paginas_v1'

const ALTURA_UTIL_RETRATO_PX = 935
const ALTURA_UTIL_PAISAGEM_PX = 620
const ALTURA_UTIL_REFERENCIAS_PX = 820

const SOBRESCRITOS = ['¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '¹⁰']

function formatarSobrescrito(numero: number): string {
  if (numero >= 1 && numero <= SOBRESCRITOS.length) {
    return SOBRESCRITOS[numero - 1]
  }
  return `(${numero})`
}

function ehBlocoNotaRodape(el: HTMLElement, textoBloco: string): boolean {
  if (el.classList.contains('nota-rodape-bloco') || el.classList.contains('nota-rodape-item')) {
    return true
  }
  if (/^[¹²³⁴⁵⁶⁷⁸⁹¹⁰]\s+Nota:/i.test(textoBloco)) return true
  if (/Nota complementar ou explicativa no rodapé\./i.test(textoBloco)) return true
  return false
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
  incluirAnexo: boolean
  anexoTitulo: string
  anexoTexto: string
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
  incluirAnexo: false,
  anexoTitulo: '',
  anexoTexto: '',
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
}

const CONTEUDO_INICIAL = `
  <h1>1 INTRODUÇÃO</h1>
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
  const [statusSalvo, setStatusSalvo] = useState<string>('Pronto')
  const [estruturaTextual, setEstruturaTextual] = useState<ItemEstrutura[]>([])
  const [listaFiguras, setListaFiguras] = useState<ItemListaElemento[]>([])
  const [listaQuadros, setListaQuadros] = useState<ItemListaElemento[]>([])
  const [listaTabelas, setListaTabelas] = useState<ItemListaElemento[]>([])
  const [paginasTextuais, setPaginasTextuais] = useState<string[][]>([[]])
  const [paginasReferencias, setPaginasReferencias] = useState<string[][]>([[]])
  const [modalTabelaAberto, setModalTabelaAberto] = useState<boolean>(false)
  const [tabelaTituloInput, setTabelaTituloInput] = useState<string>('Dados do estudo')
  const [tabelaFonteInput, setTabelaFonteInput] = useState<string>(
    'Fonte: Elaborado pelo autor (2026).',
  )
  const [tabelaLinhasInput, setTabelaLinhasInput] = useState<number>(3)
  const [tabelaColunasInput, setTabelaColunasInput] = useState<number>(3)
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
      return { ...DADOS_INICIAIS, ...JSON.parse(salvo) }
    } catch {
      return DADOS_INICIAIS
    }
  })

  const inputArquivoRef = useRef<HTMLInputElement | null>(null)
  const inputImagemRef = useRef<HTMLInputElement | null>(null)

  const exigeFichaCatalografica =
    dadosTrabalho.tipoTrabalho === 'Tese' || dadosTrabalho.tipoTrabalho === 'Dissertação'

  let contadorFolhaPre = 0
  const folhaRostoNum = ++contadorFolhaPre
  const folhaFichaNum = exigeFichaCatalografica ? ++contadorFolhaPre : null
  const folhaAprovacaoNum = ++contadorFolhaPre
  const folhaDedicatoriaNum = dadosTrabalho.incluirDedicatoria ? ++contadorFolhaPre : null
  const folhaAgradecimentosNum = dadosTrabalho.incluirAgradecimentos ? ++contadorFolhaPre : null
  const folhaEpigrafeNum = dadosTrabalho.incluirEpigrafe ? ++contadorFolhaPre : null
  const folhaResumoNum = ++contadorFolhaPre
  const folhaAbstractNum = ++contadorFolhaPre
  const folhaListaFigurasNum = ++contadorFolhaPre
  const folhaListaQuadrosNum = ++contadorFolhaPre
  const folhaListaTabelasNum = ++contadorFolhaPre
  const folhaSumarioNum = ++contadorFolhaPre

  const folhasPreTextuaisContadas = contadorFolhaPre

  const qtdFolhasReferencias = Math.max(1, paginasReferencias.length)
  let folhaPosAtual = folhasPreTextuaisContadas + paginasTextuais.length
  const folhaReferenciasInicialNum = folhaPosAtual + 1
  folhaPosAtual += qtdFolhasReferencias
  const folhaGlossarioNum = dadosTrabalho.incluirGlossario ? ++folhaPosAtual : null
  const folhaApendiceNum = dadosTrabalho.incluirApendice ? ++folhaPosAtual : null
  const folhaAnexoNum = dadosTrabalho.incluirAnexo ? ++folhaPosAtual : null

  const totalFolhasDocumento = folhaPosAtual

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      FontFamily,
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

  const inserirReferenciaCurta = () => {
    if (!editor) return
    editor.chain().focus().insertContent('(AUTOR, 2026)').run()
  }

  const inserirNotaRodape = () => {
    if (!editor) return

    const notasExistentes = Array.from(editor.view.dom.querySelectorAll('p')).filter((p) =>
      ehBlocoNotaRodape(p, (p.textContent || '').trim()),
    ).length
    const proximoNumero = notasExistentes + 1
    const simbolo = formatarSobrescrito(proximoNumero)
    const textoNota = `${simbolo} Nota: nota complementar ou explicativa no rodapé.`

    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'text',
          text: simbolo,
          marks: [{ type: 'sobrescritoMdt' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: textoNota }],
        },
        { type: 'paragraph' },
      ])
      .run()

    requestAnimationFrame(() => {
      const paragrafos = Array.from(editor.view.dom.querySelectorAll('p'))
      const alvo = paragrafos.find((p) => (p.textContent || '').trim() === textoNota)
      if (alvo) {
        alvo.classList.add('nota-rodape-item')
        recalcularPaginas()
      }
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

    const blocosMedidos: BlocoMedido[] = filhosDom.map((el) => {
      const estilos = window.getComputedStyle(el)
      const margemVertical =
        (parseFloat(estilos.marginTop) || 0) + (parseFloat(estilos.marginBottom) || 0)
      const alturaReal = el.getBoundingClientRect().height + margemVertical

      const textoBloco = (el.textContent || '').trim()
      const titulosNaPagina: { nivel: number; texto: string; pos: number }[] = []
      const figuras: { rotulo: string; titulo: string }[] = []
      const quadros: { rotulo: string; titulo: string }[] = []
      const tabelas: { rotulo: string; titulo: string }[] = []

      if (el.tagName === 'H1' || el.tagName === 'H2' || el.tagName === 'H3') {
        const nivel = el.tagName === 'H1' ? 1 : el.tagName === 'H2' ? 2 : 3
        titulosNaPagina.push({
          nivel,
          texto: textoBloco || '(Título sem nome)',
          pos: posAtual,
        })
      }

      let htmlFinal = el.outerHTML
      if (ehBlocoNotaRodape(el, textoBloco)) {
        htmlFinal = `<p class="nota-rodape-bloco">${textoBloco}</p>`
      } else if (
        /^FIGURA\s+\d+/i.test(textoBloco) ||
        /^QUADRO\s+\d+/i.test(textoBloco) ||
        /^TABELA\s+\d+/i.test(textoBloco)
      ) {
        htmlFinal = `<p class="bloco-mdt-titulo">${textoBloco}</p>`
      } else if (/^Fonte:/i.test(textoBloco)) {
        htmlFinal = `<p class="bloco-mdt-fonte">${textoBloco}</p>`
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
      }
    })

    const paginasAgrupadas: {
      blocosHtml: string[]
      titulos: { nivel: number; texto: string; pos: number }[]
      figuras: { rotulo: string; titulo: string }[]
      quadros: { rotulo: string; titulo: string }[]
      tabelas: { rotulo: string; titulo: string }[]
    }[] = []

    let atualHtml: string[] = []
    let atualTitulos: { nivel: number; texto: string; pos: number }[] = []
    let atualFiguras: { rotulo: string; titulo: string }[] = []
    let atualQuadros: { rotulo: string; titulo: string }[] = []
    let atualTabelas: { rotulo: string; titulo: string }[] = []
    let alturaAcumulada = 0

    for (const bloco of blocosMedidos) {
      const folhaEstimada = folhasPreTextuaisContadas + paginasAgrupadas.length + 1
      const orientacaoAtual = orientacaoPorFolha[folhaEstimada] || 'retrato'
      const limiteAtual =
        orientacaoAtual === 'paisagem' ? ALTURA_UTIL_PAISAGEM_PX : ALTURA_UTIL_RETRATO_PX

      if (atualHtml.length > 0 && alturaAcumulada + bloco.alturaPx > limiteAtual) {
        paginasAgrupadas.push({
          blocosHtml: atualHtml,
          titulos: atualTitulos,
          figuras: atualFiguras,
          quadros: atualQuadros,
          tabelas: atualTabelas,
        })
        atualHtml = []
        atualTitulos = []
        atualFiguras = []
        atualQuadros = []
        atualTabelas = []
        alturaAcumulada = 0
      }

      atualHtml.push(bloco.html)
      atualTitulos.push(...bloco.titulosNaPagina)
      atualFiguras.push(...bloco.figuras)
      atualQuadros.push(...bloco.quadros)
      atualTabelas.push(...bloco.tabelas)
      alturaAcumulada += bloco.alturaPx
    }

    if (atualHtml.length > 0) {
      paginasAgrupadas.push({
        blocosHtml: atualHtml,
        titulos: atualTitulos,
        figuras: atualFiguras,
        quadros: atualQuadros,
        tabelas: atualTabelas,
      })
    }

    const paginasFinal =
      paginasAgrupadas.length > 0
        ? paginasAgrupadas
        : [{ blocosHtml: [], titulos: [], figuras: [], quadros: [], tabelas: [] }]

    setPaginasTextuais(paginasFinal.map((p) => p.blocosHtml))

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

    atualizarEstado()
    editor.on('update', atualizarEstado)
    editor.on('selectionUpdate', atualizarEstado)
    window.addEventListener('resize', recalcularPaginas)

    return () => {
      editor.off('update', atualizarEstado)
      editor.off('selectionUpdate', atualizarEstado)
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
    document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const irParaSecao = (pos: number) => {
    if (!editor) return
    editor.chain().focus().setTextSelection(pos).run()
    const domNode = editor.view.domAtPos(pos).node as HTMLElement
    const elementoAlvo =
      domNode.nodeType === Node.ELEMENT_NODE ? domNode : domNode.parentElement
    elementoAlvo?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
          <style>
            @page {
              size: A4 portrait;
              margin: 0;
            }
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
            .referencias-lista { display: flex; flex-direction: column; gap: 12pt; }
            .referencias-lista p, .referencia-item { margin: 0; text-align: left; text-indent: 0; line-height: 1.15; font-size: 12pt; }
            .pos-titulo-numerado { text-align: center; font-weight: 700; text-transform: uppercase; line-height: 1.5; margin: 0 0 24pt; font-size: 12pt; }
            .pos-texto-justificado p, .glossario-item { margin: 0 0 12pt; text-align: justify; text-indent: 1.25cm; line-height: 1.5; font-size: 12pt; }
            .page-content-flow blockquote { margin: 12pt 0 12pt 4cm; padding: 0; font-size: 10pt; line-height: 1; text-align: justify; text-indent: 0; }
            .page-content-flow blockquote p { margin: 0; font-size: 10pt; line-height: 1; text-align: justify; text-indent: 0; }
            .page-content-flow p.nota-rodape-bloco { position: relative; margin: 14pt 0 12pt; padding-top: 6pt; font-size: 10pt; line-height: 1.15; text-align: justify; text-indent: 0; }
            .page-content-flow p.nota-rodape-bloco::before { content: ""; position: absolute; top: 0; left: 0; width: 5cm; border-top: 1px solid #000000; }
            .page-content-flow p.bloco-mdt-titulo, .page-content-flow p.bloco-mdt-fonte { font-size: 10pt; font-weight: 400; font-style: normal; line-height: 1.15; text-align: left; text-indent: 0; margin: 4pt 0; }
            .page-content-flow img.figura-imagem { display: block; max-width: 100%; max-height: 14cm; width: auto; height: auto; margin: 6pt auto; }
            .page-content-flow .tabela-ibge { width: 100%; border-collapse: collapse; border-top: 1.5px solid #111111; border-bottom: 1.5px solid #111111; font-size: 10pt; line-height: 1.25; }
            .page-content-flow .tabela-ibge th, .page-content-flow .tabela-ibge td { border-left: none; border-right: none; border-top: none; border-bottom: 1px solid #9ca3af; padding: 6pt 8pt; text-align: left; }
            .page-content-flow .tabela-ibge th { font-weight: 700; border-bottom: 1.5px solid #111111; }
            .page-content-flow .tabela-ibge tr:last-child td { border-bottom: none; }
            .page-content-flow h1 { font-size: 12pt; font-weight: 700; text-transform: uppercase; text-align: left; margin: 24pt 0 12pt; line-height: 1.5; }
            .page-content-flow h2 { font-size: 12pt; font-weight: 400; text-transform: uppercase; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
            .page-content-flow h3 { font-size: 12pt; font-weight: 700; font-style: normal; text-transform: none; text-align: left; margin: 18pt 0 12pt; line-height: 1.5; }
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
      const urlDocx = 'https://esm.sh/docx@8.5.0'
      const docxMod: Record<string, any> = await import(/* @vite-ignore */ urlDocx)
      const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        AlignmentType,
        HeadingLevel,
        PageBreak,
        Table,
        TableRow,
        TableCell,
        WidthType,
        BorderStyle,
      } = docxMod

      const filhosDom = Array.from(editor.view.dom.children) as HTMLElement[]
      const filhosRefDom = editorReferencias
        ? (Array.from(editorReferencias.view.dom.children) as HTMLElement[])
        : []

      const extrairRuns = (el: HTMLElement, tamanhoPt = 12): (typeof TextRun)[] => {
        const runs: (typeof TextRun)[] = []
        const caminhar = (no: ChildNode, negrito: boolean, italico: boolean) => {
          if (no.nodeType === Node.TEXT_NODE) {
            const val = no.textContent || ''
            if (val) {
              runs.push(
                new TextRun({
                  text: val,
                  bold: negrito,
                  italics: italico,
                  size: tamanhoPt * 2,
                  font: 'Times New Roman',
                }),
              )
            }
          } else if (no.nodeType === Node.ELEMENT_NODE) {
            const tag = (no as HTMLElement).tagName.toUpperCase()
            const proxNegrito = negrito || tag === 'STRONG' || tag === 'B'
            const proxItalico = italico || tag === 'EM' || tag === 'I'
            Array.from(no.childNodes).forEach((filho) => caminhar(filho, proxNegrito, proxItalico))
          }
        }
        Array.from(el.childNodes).forEach((filho) => caminhar(filho, false, false))
        return runs.length > 0
          ? runs
          : [new TextRun({ text: '', size: tamanhoPt * 2, font: 'Times New Roman' })]
      }

      const secoesDocx: unknown[] = []

      const tituloCompleto = dadosTrabalho.subtitulo.trim()
        ? `${dadosTrabalho.titulo.trim() || 'TÍTULO DO TRABALHO'}: ${dadosTrabalho.subtitulo.trim()}`
        : dadosTrabalho.titulo.trim() || 'TÍTULO DO TRABALHO'

      secoesDocx.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 120 },
          children: [
            new TextRun({
              text: 'UNIVERSIDADE FEDERAL DE SANTA MARIA',
              bold: true,
              size: 28,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 120 },
          children: [
            new TextRun({
              text: (dadosTrabalho.centroEnsino.trim() || '[NOME DO CENTRO DE ENSINO]').toUpperCase(),
              size: 26,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 1200 },
          children: [
            new TextRun({
              text: dadosTrabalho.programaOuCurso.trim()
                ? `PROGRAMA DE PÓS-GRADUAÇÃO EM ${dadosTrabalho.programaOuCurso.trim().toUpperCase()}`
                : '[NOME DO PROGRAMA OU CURSO]',
              size: 26,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 1200 },
          children: [
            new TextRun({
              text: dadosTrabalho.autor.trim() || 'Nome completo do autor',
              size: 28,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 1800 },
          children: [
            new TextRun({
              text: tituloCompleto.toUpperCase(),
              bold: true,
              size: 28,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 80 },
          children: [
            new TextRun({
              text: dadosTrabalho.local.trim() || 'Santa Maria, RS',
              size: 26,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 0 },
          children: [
            new TextRun({
              text: dadosTrabalho.ano.trim() || '2026',
              size: 26,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({ children: [new PageBreak()] }),
      )

      secoesDocx.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 1200 },
          children: [
            new TextRun({
              text: dadosTrabalho.autor.trim() || 'Nome completo do autor',
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 1200 },
          children: [
            new TextRun({
              text: tituloCompleto.toUpperCase(),
              bold: true,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { left: 3969 },
          spacing: { line: 276, after: 480 },
          children: [
            new TextRun({
              text: montarNotaApresentacao(dadosTrabalho),
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: 3969 },
          spacing: { line: 276, after: 1200 },
          children: [
            new TextRun({
              text: `Orientador(a): ${dadosTrabalho.orientador.trim() || '[Nome completo do orientador]'}`,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 80 },
          children: [
            new TextRun({
              text: dadosTrabalho.local.trim() || 'Santa Maria, RS',
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 0 },
          children: [
            new TextRun({
              text: dadosTrabalho.ano.trim() || '2026',
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({ children: [new PageBreak()] }),
      )

      secoesDocx.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 720 },
          children: [
            new TextRun({
              text: (dadosTrabalho.autor.trim() || 'NOME COMPLETO DO AUTOR').toUpperCase(),
              bold: true,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 720 },
          children: [
            new TextRun({
              text: tituloCompleto.toUpperCase(),
              bold: true,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { left: 3969 },
          spacing: { line: 276, after: 480 },
          children: [
            new TextRun({
              text: montarNotaApresentacao(dadosTrabalho),
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 480 },
          children: [
            new TextRun({
              text: `Aprovada em ${dadosTrabalho.dataAprovacao.trim() || '[dia] de [mês] de [ano]'}:`,
              bold: true,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 360 },
          children: [
            new TextRun({
              text: `________________________________________\n${dadosTrabalho.orientador.trim() || 'Nome completo, titulação (UFSM)'} (Presidente/Orientador)`,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 360 },
          children: [
            new TextRun({
              text: `________________________________________\n${dadosTrabalho.banca1.trim() || 'Nome completo, titulação (Instituição)'}`,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 720 },
          children: [
            new TextRun({
              text: `________________________________________\n${dadosTrabalho.banca2.trim() || 'Nome completo, titulação (Instituição)'}`,
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 80 },
          children: [
            new TextRun({
              text: dadosTrabalho.local.trim() || 'Santa Maria, RS',
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 276, after: 0 },
          children: [
            new TextRun({
              text: dadosTrabalho.ano.trim() || '2026',
              size: 24,
              font: 'Times New Roman',
            }),
          ],
        }),
        new Paragraph({ children: [new PageBreak()] }),
      )

      if (dadosTrabalho.resumoTexto.trim()) {
        secoesDocx.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { line: 360, after: 360 },
            children: [
              new TextRun({
                text: 'RESUMO',
                bold: true,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { line: 276, after: 360 },
            children: [
              new TextRun({
                text: `${tituloCompleto.toUpperCase()}\nAUTOR(A): ${dadosTrabalho.autor.trim() || 'Incluir nome'}\nORIENTADOR(A): ${dadosTrabalho.orientador.trim() || 'Incluir nome'}`,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { line: 276, after: 360 },
            children: [
              new TextRun({
                text: dadosTrabalho.resumoTexto.trim(),
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { line: 276, after: 0 },
            children: [
              new TextRun({
                text: 'Palavras-chave: ',
                bold: true,
                size: 24,
                font: 'Times New Roman',
              }),
              new TextRun({
                text: dadosTrabalho.palavrasChave.trim() || 'Palavra 1. Palavra 2. Palavra 3.',
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({ children: [new PageBreak()] }),
        )
      }

      if (dadosTrabalho.abstractTexto.trim()) {
        const tituloEn = dadosTrabalho.subtituloIngles.trim()
          ? `${dadosTrabalho.tituloIngles.trim() || 'TITLE OF THE WORK'}: ${dadosTrabalho.subtituloIngles.trim()}`
          : dadosTrabalho.tituloIngles.trim() || 'TITLE OF THE WORK'
        secoesDocx.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { line: 360, after: 360 },
            children: [
              new TextRun({
                text: 'ABSTRACT',
                bold: true,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { line: 276, after: 360 },
            children: [
              new TextRun({
                text: `${tituloEn.toUpperCase()}\nAUTHOR: ${dadosTrabalho.autor.trim() || 'Include name'}\nADVISOR: ${dadosTrabalho.orientador.trim() || 'Include name'}`,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { line: 276, after: 360 },
            children: [
              new TextRun({
                text: dadosTrabalho.abstractTexto.trim(),
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { line: 276, after: 0 },
            children: [
              new TextRun({
                text: 'Keywords: ',
                bold: true,
                size: 24,
                font: 'Times New Roman',
              }),
              new TextRun({
                text: dadosTrabalho.keywords.trim() || 'Keyword 1. Keyword 2. Keyword 3.',
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
          new Paragraph({ children: [new PageBreak()] }),
        )
      }

      for (const el of filhosDom) {
        const textoBloco = (el.textContent || '').trim()
        if (!textoBloco && el.tagName !== 'TABLE') continue

        if (el.tagName === 'H1') {
          secoesDocx.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 480, after: 240, line: 360 },
              children: [
                new TextRun({
                  text: textoBloco.toUpperCase(),
                  bold: true,
                  size: 24,
                  font: 'Times New Roman',
                }),
              ],
            }),
          )
        } else if (el.tagName === 'H2') {
          secoesDocx.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 360, after: 240, line: 360 },
              children: [
                new TextRun({
                  text: textoBloco.toUpperCase(),
                  bold: false,
                  size: 24,
                  font: 'Times New Roman',
                }),
              ],
            }),
          )
        } else if (el.tagName === 'H3') {
          secoesDocx.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_3,
              spacing: { before: 360, after: 240, line: 360 },
              children: [
                new TextRun({
                  text: textoBloco,
                  bold: true,
                  size: 24,
                  font: 'Times New Roman',
                }),
              ],
            }),
          )
        } else if (el.tagName === 'BLOCKQUOTE') {
          secoesDocx.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              indent: { left: 2268 },
              spacing: { line: 240, after: 240 },
              children: extrairRuns(el, 10),
            }),
          )
        } else if (el.tagName === 'TABLE') {
          const linhasHtml = Array.from(el.querySelectorAll('tr'))
          const rowsDocx = linhasHtml.map(
            (tr) =>
              new TableRow({
                children: Array.from(tr.children).map(
                  (cel) =>
                    new TableCell({
                      width: {
                        size: 100 / Math.max(1, tr.children.length),
                        type: WidthType.PERCENTAGE,
                      },
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 6, color: '111111' },
                        bottom: { style: BorderStyle.SINGLE, size: 6, color: '111111' },
                        left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                        right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                      },
                      children: [
                        new Paragraph({
                          spacing: { line: 240, after: 0 },
                          children: [
                            new TextRun({
                              text: (cel.textContent || '').trim(),
                              bold: cel.tagName.toUpperCase() === 'TH',
                              size: 20,
                              font: 'Times New Roman',
                            }),
                          ],
                        }),
                      ],
                    }),
                ),
              }),
          )
          if (rowsDocx.length > 0) {
            secoesDocx.push(
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: rowsDocx,
              }),
            )
          }
        } else if (ehBlocoNotaRodape(el, textoBloco)) {
          secoesDocx.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { line: 240, before: 240, after: 200 },
              children: extrairRuns(el, 10),
            }),
          )
        } else {
          secoesDocx.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              indent: { firstLine: 709 },
              spacing: { line: 360, after: 240 },
              children: extrairRuns(el, 12),
            }),
          )
        }
      }

      if (filhosRefDom.some((el) => (el.textContent || '').trim().length > 0)) {
        secoesDocx.push(
          new Paragraph({ children: [new PageBreak()] }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { line: 360, after: 360 },
            children: [
              new TextRun({
                text: 'REFERÊNCIAS',
                bold: true,
                size: 24,
                font: 'Times New Roman',
              }),
            ],
          }),
        )

        for (const el of filhosRefDom) {
          const tRef = (el.textContent || '').trim()
          if (!tRef) continue
          secoesDocx.push(
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { line: 240, after: 200 },
              children: extrairRuns(el, 12),
            }),
          )
        }
      }

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 },
                margin: { top: 1701, right: 1134, bottom: 1134, left: 1701 },
              },
            },
            children: secoesDocx,
          },
        ],
      })

      const blob = await Packer.toBlob(doc)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'trabalho-mdt-ufsm.docx'
      link.click()
      URL.revokeObjectURL(url)
      setStatusSalvo('Arquivo .docx exportado com sucesso')
    } catch {
      setStatusSalvo(
        'Não foi possível gerar o .docx agora (verifique sua conexão para carregar a biblioteca)',
      )
    }
  }

  const exportarJson = () => {
    if (!editor) return
    const dados = {
      versao: 27,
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
          const dadosMesclados = { ...DADOS_INICIAIS, ...parsed.dadosTrabalho }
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

  const entradasGlossario = dadosTrabalho.glossarioTexto
    .split(/\n+/)
    .map((g) => g.trim())
    .filter(Boolean)

  const paragrafosApendice = dadosTrabalho.apendiceTexto
    .split(/\n+/)
    .map((a) => a.trim())
    .filter(Boolean)

  const paragrafosAnexo = dadosTrabalho.anexoTexto
    .split(/\n+/)
    .map((ax) => ax.trim())
    .filter(Boolean)

  const tituloApendiceFormatado = dadosTrabalho.apendiceTitulo.trim()
    ? `APÊNDICE A - ${dadosTrabalho.apendiceTitulo.trim().toUpperCase()}`
    : 'APÊNDICE A - TÍTULO DO APÊNDICE'

  const tituloAnexoFormatado = dadosTrabalho.anexoTitulo.trim()
    ? `ANEXO A - ${dadosTrabalho.anexoTitulo.trim().toUpperCase()}`
    : 'ANEXO A - TÍTULO DO ANEXO'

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
    ...(dadosTrabalho.incluirApendice && folhaApendiceNum !== null
      ? [
          {
            id: 'sumario-apendice',
            nivel: 1,
            texto: tituloApendiceFormatado,
            folha: folhaApendiceNum,
            alvoId: 'folha-apendice',
          },
        ]
      : []),
    ...(dadosTrabalho.incluirAnexo && folhaAnexoNum !== null
      ? [
          {
            id: 'sumario-anexo',
            nivel: 1,
            texto: tituloAnexoFormatado,
            folha: folhaAnexoNum,
            alvoId: 'folha-anexo',
          },
        ]
      : []),
  ]

  return (
    <div className="app-container">
      <header className="topbar">
        <div>
          <h1 className="brand-title">Editor MDT UFSM</h1>
          <p className="brand-subtitle">Exportação PDF e DOCX, seções, tabelas e folhas A4</p>
        </div>

        <div className="toolbar">
          <div className="toolbar-group">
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
              title="Seção primária (1 INTRODUÇÃO): maiúsculas e negrito"
              className={`btn ${editor?.isActive('heading', { level: 1 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              <Heading1 size={15} />
              Seção 1
            </button>

            <button
              type="button"
              title="Seção secundária (1.1 ...): maiúsculas"
              className={`btn ${editor?.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 size={15} />
              Seção 2
            </button>

            <button
              type="button"
              title="Seção terciária (1.1.1 ...): negrito"
              className={`btn ${editor?.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            >
              <Heading3 size={15} />
              Seção 3
            </button>

            <button
              type="button"
              title="Citação direta com mais de 3 linhas (recuo 4 cm, fonte 10, espaço simples)"
              className={`btn ${editor?.isActive('blockquote') ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote size={15} />
              Citação longa
            </button>

            <button
              type="button"
              title="Inserir referência curta autor-data no texto"
              className="btn"
              onClick={inserirReferenciaCurta}
            >
              <BookMarked size={15} />
              Ref. curta
            </button>

            <button
              type="button"
              title="Inserir chamada numerada e nota de rodapé com filete de 5 cm e fonte 10pt"
              className="btn"
              onClick={inserirNotaRodape}
            >
              <FileText size={15} />
              Nota rodapé
            </button>

            <button
              type="button"
              className={`btn ${editor?.isActive('paragraph') ? 'is-active' : ''}`}
              onClick={() => editor?.chain().focus().setParagraph().run()}
            >
              <Type size={15} />
              Parágrafo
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
              Figura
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
              Quadro
            </button>

            <button
              type="button"
              title="Configurar e inserir Tabela no padrão IBGE / MDT"
              className="btn"
              onClick={() => inserirBlocoMdt('tabela')}
            >
              <TableIcon size={15} />
              Tabela
            </button>
          </div>

          <div className="toolbar-group">
            <button type="button" className="btn btn-primary" onClick={exportarJson}>
              <Download size={15} />
              Salvar .json
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => inputArquivoRef.current?.click()}
            >
              <FolderOpen size={15} />
              Abrir .json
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
              className="btn btn-export"
              onClick={exportarPdfLimpo}
            >
              <FileDown size={15} />
              Exportar .pdf
            </button>

            <button
              type="button"
              title="Exportar documento no formato Word (.docx)"
              className="btn btn-export"
              onClick={exportarDocx}
            >
              <FileDown size={15} />
              Exportar .docx
            </button>
          </div>
        </div>
      </header>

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

      <main className="workspace">
        <aside className="sidebar">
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
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-lista-figuras')}
                    className="outline-item outline-pre"
                  >
                    Lista de Figuras (f. {folhaListaFigurasNum})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-lista-quadros')}
                    className="outline-item outline-pre"
                  >
                    Lista de Quadros (f. {folhaListaQuadrosNum})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-lista-tabelas')}
                    className="outline-item outline-pre"
                  >
                    Lista de Tabelas (f. {folhaListaTabelasNum})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => irParaElementoId('folha-sumario')}
                    className="outline-item outline-pre"
                  >
                    Sumário (f. {folhaSumarioNum})
                  </button>
                </li>
              </ul>

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Elementos textuais</h2>

              {estruturaTextual.length === 0 ? (
                <p className="outline-empty">
                  Crie títulos com Seção 1, Seção 2 ou Seção 3 para montar o mapa do corpo do texto.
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
                {folhaApendiceNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-apendice')}
                      className="outline-item outline-pos"
                    >
                      Apêndice A (p. {folhaApendiceNum})
                    </button>
                  </li>
                )}
                {folhaAnexoNum !== null && (
                  <li>
                    <button
                      type="button"
                      onClick={() => irParaElementoId('folha-anexo')}
                      className="outline-item outline-pos"
                    >
                      Anexo A (p. {folhaAnexoNum})
                    </button>
                  </li>
                )}
              </ul>
            </>
          ) : (
            <div className="meta-form">
              <h2 className="sidebar-title">Identificação (Capa e Folha de Rosto)</h2>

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

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Folha de Aprovação</h2>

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

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Pré-textuais opcionais</h2>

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

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Resumo e Abstract</h2>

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

              <hr className="sidebar-divider" />
              <h2 className="sidebar-title">Elementos pós-textuais</h2>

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
                Incluir Apêndice (opcional)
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
                </>
              )}

              <label className="meta-checkbox-row">
                <input
                  type="checkbox"
                  checked={dadosTrabalho.incluirAnexo}
                  onChange={(e) => atualizarCampo('incluirAnexo', e.target.checked)}
                />
                Incluir Anexo (opcional)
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
                </>
              )}
            </div>
          )}
        </aside>

        <div className="sheet-wrapper">
          <div className="status-bar">
            <span>
              {totalFolhasDocumento} folha(s) contada(s) - numeração visível a partir da Introdução (p.{' '}
              {folhasPreTextuaisContadas + 1})
            </span>
            <span>{statusSalvo}</span>
          </div>

          <div className="pages-stack">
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

            {/* 10. LISTA DE FIGURAS */}
            <article id="folha-lista-figuras" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">LISTA DE FIGURAS</h2>

              {listaFiguras.length === 0 ? (
                <p className="lista-vazia-aviso">
                  Nenhuma figura identificada no texto ainda. Quando você inserir figuras no corpo do
                  trabalho, elas aparecerão listadas aqui automaticamente na ordem de ocorrência.
                </p>
              ) : (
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
              )}

              <span className="page-badge">
                Folha {folhaListaFigurasNum} (pré-textual - sem número)
              </span>
            </article>

            {/* 11. LISTA DE QUADROS */}
            <article id="folha-lista-quadros" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">LISTA DE QUADROS</h2>

              {listaQuadros.length === 0 ? (
                <p className="lista-vazia-aviso">
                  Nenhum quadro identificado no texto ainda. Quando você inserir quadros no corpo do
                  trabalho, eles aparecerão listados aqui automaticamente na ordem de ocorrência.
                </p>
              ) : (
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
              )}

              <span className="page-badge">
                Folha {folhaListaQuadrosNum} (pré-textual - sem número)
              </span>
            </article>

            {/* 12. LISTA DE TABELAS */}
            <article id="folha-lista-tabelas" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">LISTA DE TABELAS</h2>

              {listaTabelas.length === 0 ? (
                <p className="lista-vazia-aviso">
                  Nenhuma tabela identificada no texto ainda. Quando você inserir tabelas no corpo do
                  trabalho, elas aparecerão listadas aqui automaticamente na ordem de ocorrência.
                </p>
              ) : (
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
              )}

              <span className="page-badge">
                Folha {folhaListaTabelasNum} (pré-textual - sem número)
              </span>
            </article>

            {/* 13. SUMÁRIO */}
            <article id="folha-sumario" className="a4-page" style={{ fontFamily: fonteAtual }}>
              <h2 className="resumo-titulo-secao">SUMÁRIO</h2>

              {entradasSumario.length === 0 ? (
                <p className="lista-vazia-aviso">
                  Nenhuma seção criada no corpo do texto ainda. Use Seção 1, Seção 2 ou Seção 3 para
                  preencher o sumário automaticamente.
                </p>
              ) : (
                <ul className="sumario-lista">
                  {entradasSumario.map((item) => (
                    <li key={item.id} className="sumario-item">
                      <span
                        className={
                          item.nivel === 1
                            ? 'sumario-titulo-1'
                            : item.nivel === 2
                              ? 'sumario-titulo-2'
                              : 'sumario-titulo-3'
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

            {/* 14. FOLHAS DOS ELEMENTOS TEXTUAIS */}
            {paginasTextuais.map((blocosDaPagina, indice) => {
              const numeroFolhaReal = folhasPreTextuaisContadas + indice + 1
              const orientacaoAtual = orientacaoPorFolha[numeroFolhaReal] || 'retrato'

              const blocosCorpo = blocosDaPagina.filter(
                (html) => !html.includes('nota-rodape-bloco'),
              )
              const blocosRodape = blocosDaPagina.filter((html) =>
                html.includes('nota-rodape-bloco'),
              )

              return (
                <article
                  key={numeroFolhaReal}
                  className={`a4-page ${orientacaoAtual === 'paisagem' ? 'is-paisagem' : ''}`}
                  style={{
                    fontFamily: fonteAtual,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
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
                    dangerouslySetInnerHTML={{ __html: blocosCorpo.join('') }}
                  />

                  {blocosRodape.length > 0 && (
                    <div
                      className="page-content-flow"
                      style={{ marginTop: '24pt' }}
                      dangerouslySetInnerHTML={{ __html: blocosRodape.join('') }}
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

            {/* 17. PÓS-TEXTUAL 3: APÊNDICE */}
            {dadosTrabalho.incluirApendice && folhaApendiceNum !== null && (
              <article
                id="folha-apendice"
                className="a4-page pos-texto-justificado"
                style={{ fontFamily: fonteAtual }}
              >
                <span className="page-number">{folhaApendiceNum}</span>
                <h2 className="pos-titulo-numerado">{tituloApendiceFormatado}</h2>

                {paragrafosApendice.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha o conteúdo do Apêndice A na aba Dados à esquerda.
                  </p>
                ) : (
                  paragrafosApendice.map((p, idx) => <p key={idx}>{p}</p>)
                )}

                <span className="page-badge">Folha {folhaApendiceNum} (pós-textual opcional)</span>
              </article>
            )}

            {/* 18. PÓS-TEXTUAL 4: ANEXO */}
            {dadosTrabalho.incluirAnexo && folhaAnexoNum !== null && (
              <article
                id="folha-anexo"
                className="a4-page pos-texto-justificado"
                style={{ fontFamily: fonteAtual }}
              >
                <span className="page-number">{folhaAnexoNum}</span>
                <h2 className="pos-titulo-numerado">{tituloAnexoFormatado}</h2>

                {paragrafosAnexo.length === 0 ? (
                  <p className="lista-vazia-aviso">
                    Preencha o conteúdo do Anexo A na aba Dados à esquerda.
                  </p>
                ) : (
                  paragrafosAnexo.map((p, idx) => <p key={idx}>{p}</p>)
                )}

                <span className="page-badge">Folha {folhaAnexoNum} (pós-textual opcional)</span>
              </article>
            )}
          </div>

          <section className="editor-source-panel">
            <h2 className="editor-source-title">
              Área de digitação do corpo do texto (sincronizada com as folhas textuais acima)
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

          <section className="editor-source-panel">
            <h2 className="editor-source-title">
              Área de edição das Referências (cada parágrafo é uma referência; use Negrito nos
              destaques do MDT)
            </h2>
            <EditorContent editor={editorReferencias} />
          </section>
        </div>
      </main>
    </div>
  )
}

export default App