import type { ReactNode } from 'react'
import type { Town } from '../types.js'
import { TownCard } from '../components/TownCard.js'
import { SITE_LINK_URL } from '../format.js'

interface Props {
  nick: string
  towns: Town[] | null
}

export function TownScreen({ nick, towns }: Props): ReactNode {
  const trimmed = nick.trim()
  const allTowns = towns ?? []
  const own = trimmed === '' ? null : findTown(allTowns, trimmed)

  return (
    <>
      <h2 className="screen-title">Мой город</h2>
      {own !== null ? (
        <TownCard town={own} />
      ) : (
        <>
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>
              {trimmed === ''
                ? 'Укажите ник на вкладке «Профиль» — здесь появится карточка вашего города.'
                : (
                  <>
                    Ник <span className="mono">{trimmed}</span> пока не состоит в городе. Привязать:{' '}
                    <a href={SITE_LINK_URL} target="_blank" rel="noreferrer">
                      код на сайте → /link КОД в игре
                    </a>
                    .
                  </>
                )}
            </p>
          </div>
          <h2 className="screen-title">Города сервера</h2>
          {allTowns.length === 0 ? (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                Сейчас на сервере нет городов — самое время основать первый.
              </p>
            </div>
          ) : (
            allTowns.map((town) => <TownCard key={town.uuid} town={town} />)
          )}
        </>
      )}
    </>
  )
}

function findTown(towns: Town[], nick: string): Town | null {
  const lower = nick.toLowerCase()
  return towns.find((town) => town.residents.some((r) => r.name.toLowerCase() === lower)) ?? null
}
