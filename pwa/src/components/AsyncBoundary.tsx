import type { ReactNode } from 'react'

interface Props {
  loading: boolean
  error: string | null
  empty: boolean
  emptyText: string
  onReload: () => void
  children: ReactNode
}

/** Renders the four mandatory states: loading skeleton, error, empty, content. */
export function AsyncBoundary({ loading, error, empty, emptyText, onReload, children }: Props): ReactNode {
  if (loading && error === null) {
    return (
      <div className="card" aria-busy="true">
        <div className="skeleton" style={{ width: '40%', height: 18, marginBottom: 12 }} />
        <div className="skeleton" style={{ width: '90%', marginBottom: 8 }} />
        <div className="skeleton" style={{ width: '75%' }} />
      </div>
    )
  }
  if (error !== null) {
    return (
      <div className="card error-box" role="alert">
        <h2>Не удалось загрузить</h2>
        <p className="muted">{error}</p>
        <button type="button" className="button" onClick={onReload}>
          Повторить
        </button>
      </div>
    )
  }
  if (empty) {
    return (
      <div className="card">
        <p className="muted" style={{ margin: 0 }}>
          {emptyText}
        </p>
      </div>
    )
  }
  return <>{children}</>
}
