import s from './Ficha.module.css'

/** Mostra um valor da ficha, ou o selo "pendente" quando ainda não foi definido. */
export function Valor({ valor }: { valor: string | number | null }) {
  return valor === null ? <span className={s.pendente}>pendente</span> : <>{valor}</>
}
