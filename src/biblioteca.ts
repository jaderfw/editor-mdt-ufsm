export interface DocumentoSalvo {
  id: string
  nome: string
  atualizadoEm: string
  fontePadrao: string
  dadosTrabalho: any
  orientacaoPorFolha: Record<number, 'retrato' | 'paisagem'>
  conteudo: any
  referencias: any
}

export interface MetaDocumento {
  id: string
  nome: string
  atualizadoEm: string
}

export interface EstadoAbas {
  abertos: string[]
  ativo: string | null
}

const DB_NOME = 'editor_mdt_ufsm_biblioteca_v1'
const LOJA = 'documentos'
const ESTADO_KEY = 'editor_mdt_ufsm_abas_v1'

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(LOJA, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function operar<T>(
  modo: IDBTransactionMode,
  fn: (loja: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await abrirBanco()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(LOJA, modo).objectStore(LOJA))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const salvarDocumento = (doc: DocumentoSalvo) =>
  operar('readwrite', (l) => l.put(doc))

export const lerDocumento = (id: string) =>
  operar<DocumentoSalvo | undefined>('readonly', (l) => l.get(id))

export const excluirDocumento = (id: string) => operar('readwrite', (l) => l.delete(id))

export async function listarMetadados(): Promise<MetaDocumento[]> {
  const todos = await operar<DocumentoSalvo[]>('readonly', (l) => l.getAll())
  return todos
    .map((d) => ({ id: d.id, nome: d.nome, atualizadoEm: d.atualizadoEm }))
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
}

export function lerEstadoAbas(): EstadoAbas {
  try {
    const salvo = localStorage.getItem(ESTADO_KEY)
    if (salvo) {
      const p = JSON.parse(salvo)
      return {
        abertos: Array.isArray(p.abertos) ? p.abertos : [],
        ativo: typeof p.ativo === 'string' ? p.ativo : null,
      }
    }
  } catch {
    /* estado inválido: recomeça */
  }
  return { abertos: [], ativo: null }
}

export const salvarEstadoAbas = (estado: EstadoAbas) =>
  localStorage.setItem(ESTADO_KEY, JSON.stringify(estado))

export const novoIdDocumento = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`