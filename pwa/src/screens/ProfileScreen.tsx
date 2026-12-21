import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ServerStatus, Town } from '../types.js'
import { SITE_LINK_URL, SITE_URL } from '../format.js'
import { StatusCard } from '../components/StatusCard.js'
import { InstallSection } from '../components/InstallSection.js'

interface Props {
  nick: string
  onNickChange: (nick: string) => void
  status: ServerStatus | null
  towns: Town[] | null
}

export function ProfileScreen({ nick, onNickChange, status, towns }: Props): ReactNode {
  const [showSteps, setShowSteps] = useState(false)
  const trimmed = nick.trim()
  const resident = trimmed === null || trimmed === '' ? null : findResident(towns ?? [], trimmed)

  return (
    <>
      <div className="logo-row">
        <img src="/icon-192.png" alt="NexLand" />
        <div>
          <h1>NexLand</h1>
          <div className="logo-sub">профиль игрока · города · новости</div>
        </div>
      </div>

      <StatusCard status={status} />

      <div className="card">
        <div className="card-title">
          <h2>Мой ник</h2>
        </div>
        <input
          className="input mono"
          placeholder="Ваш игровой ник"
          value={nick}
          onChange={(event) => onNickChange(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={16}
        />
        {trimmed !== '' && (
          <p className="muted" style={{ marginBottom: 0 }}>
            {resident !== null
              ? `Ник привязан, город: ${resident.townName}`
              : towns === null
                ? 'Проверяем статус…'
                : 'Ник пока не в городе'}
          </p>
        )}
        {resident !== null && (
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Карточка города — на вкладке «Мой город».
          </p>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <h2>Аккаунт</h2>
        </div>
        <a className="button" href={SITE_URL} target="_blank" rel="noreferrer">
          Открыть сайт — регистрация / вход
        </a>
        <button type="button" className="button" onClick={() => setShowSteps((v) => !v)}>
          Как привязать ник
        </button>
        {showSteps && (
          <ol className="steps muted">
            <li>
              Получите код на сайте:{' '}
              <a href={SITE_LINK_URL} target="_blank" rel="noreferrer">
                site.nexland.cc/link
              </a>{' '}
              — код живёт 10 минут.
            </li>
            <li>
              В игре введите <span className="mono">/link КОД</span>.
            </li>
            <li>Статус привязки появится здесь — приложение читает данные города по нику.</li>
          </ol>
        )}
      </div>

      <InstallSection />
    </>
  )
}

interface ResidentMatch {
  townName: string
}

function findResident(towns: Town[], nick: string): ResidentMatch | null {
  const lower = nick.toLowerCase()
  for (const town of towns) {
    if (town.residents.some((r) => r.name.toLowerCase() === lower)) {
      return { townName: town.name }
    }
  }
  return null
}
