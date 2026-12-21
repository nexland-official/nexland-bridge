import type { ReactNode } from 'react'
import type { ServerStatus } from '../types.js'

export function StatusCard({ status }: { status: ServerStatus | null }): ReactNode {
  if (status === null) return null
  return (
    <div className="card">
      <div className="card-title">
        <h2>Сервер</h2>
        <span className="muted mono">mc.nexland.cc</span>
      </div>
      <div className="kv">
        <span className="k">Статус</span>
        <span>
          <span className={`dot ${status.online ? 'online' : 'offline'}`} />
          {status.online ? 'онлайн' : 'недоступен'}
        </span>
      </div>
      {status.online && (
        <>
          <div className="kv">
            <span className="k">Игроки</span>
            <span>
              {status.playersOnline}/{status.playersMax}
            </span>
          </div>
          {status.version !== null && (
            <div className="kv">
              <span className="k">Версия</span>
              <span>{status.version}</span>
            </div>
          )}
          {status.motd !== '' && (
            <div className="kv">
              <span className="k">MOTD</span>
              <span style={{ textAlign: 'right' }}>{status.motd}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
