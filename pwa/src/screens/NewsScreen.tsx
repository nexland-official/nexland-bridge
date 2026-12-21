import type { ReactNode } from 'react'
import type { NewsItem } from '../types.js'
import { formatDate } from '../format.js'

export function NewsScreen({ items }: { items: NewsItem[] | null }): ReactNode {
  return (
    <>
      <h2 className="screen-title">Новости</h2>
      {items === null || items.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>Скоро здесь будут новости</p>
        </div>
      ) : (
        items.map((item) => (
          <article className="card" key={item.id}>
            <div className="news-date">{formatDate(new Date(item.date).getTime())}</div>
            <h2 style={{ margin: '4px 0 6px' }}>{item.title}</h2>
            <p style={{ margin: 0 }}>{item.body}</p>
          </article>
        ))
      )}
    </>
  )
}
