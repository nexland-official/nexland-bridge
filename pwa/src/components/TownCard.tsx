import type { ReactNode } from 'react'
import type { Town } from '../types.js'
import { claimsLimit, formatDate, formatMoney, homeBlockLabel, lastOnlineLabel, residentsLabel } from '../format.js'

export function TownCard({ town }: { town: Town }): ReactNode {
  const limit = claimsLimit(town)
  const share = limit > 0 ? Math.min(100, Math.round((town.claimsUsed / limit) * 100)) : 0
  return (
    <div className="card">
      <div className="card-title">
        <h2>{town.name}</h2>
        <span className="muted">{residentsLabel(town.residents.length)}</span>
      </div>
      <div className="kv">
        <span className="k">Мэр</span>
        <span>{town.mayor || '—'}</span>
      </div>
      <div className="kv">
        <span className="k">Основан</span>
        <span>{formatDate(town.registered)}</span>
      </div>
      <div className="kv">
        <span className="k">HomeBlock</span>
        <span className="mono">{homeBlockLabel(town.homeBlock)}</span>
      </div>
      <div className="kv">
        <span className="k">Доступ</span>
        <span>
          {town.isPublic ? 'публичный' : 'закрытый'}
          {town.open ? ', открыт для вступления' : ''}
        </span>
      </div>
      <div className="kv">
        <span className="k">Банк города</span>
        <span>{formatMoney(town.bank)}</span>
      </div>
      <div className="kv">
        <span className="k">Участки</span>
        <span>
          {town.claimsUsed} / {limit > 0 ? limit : '—'}
        </span>
      </div>
      {limit > 0 && (
        <div className="progress" role="presentation">
          <div className="progress-fill" style={{ width: `${share}%` }} />
        </div>
      )}
      {town.residents.length > 0 && (
        <div style={{ marginTop: 10 }}>
          {town.residents.map((resident) => (
            <div className="kv" key={resident.name}>
              <span>
                {resident.name}
                {resident.ranks.map((rank) => (
                  <span className="badge rank" key={rank}>
                    {rank}
                  </span>
                ))}
              </span>
              <span className="muted">{lastOnlineLabel(resident.lastOnline)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
