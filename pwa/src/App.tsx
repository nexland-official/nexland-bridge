import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { fetchNews, fetchStatus, fetchTowns } from './api.js'
import { useAsync } from './useAsync.js'
import type { NewsItem, ServerStatus, Town } from './types.js'
import { AsyncBoundary } from './components/AsyncBoundary.js'
import { ProfileScreen } from './screens/ProfileScreen.js'
import { TownScreen } from './screens/TownScreen.js'
import { NewsScreen } from './screens/NewsScreen.js'

const NICK_STORAGE_KEY = 'nexland.nick'

type Tab = 'profile' | 'town' | 'news'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'profile', label: 'Профиль' },
  { id: 'town', label: 'Мой город' },
  { id: 'news', label: 'Новости' },
]

function loadNick(): string {
  try {
    return localStorage.getItem(NICK_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function App(): ReactNode {
  const [tab, setTab] = useState<Tab>('profile')
  const [nick, setNick] = useState<string>(loadNick)

  const status = useAsync<ServerStatus>(fetchStatus)
  const towns = useAsync<Town[]>(async () => (await fetchTowns()).towns)
  const news = useAsync<NewsItem[]>(async () => (await fetchNews()).items)

  const onNickChange = useCallback((value: string): void => {
    setNick(value)
    try {
      localStorage.setItem(NICK_STORAGE_KEY, value)
    } catch {
      // localStorage may be unavailable (private mode); the session still works
    }
  }, [])

  return (
    <>
      <main style={{ flex: 1 }}>
        <AsyncBoundary
          loading={status.loading && status.data === null}
          error={status.error}
          empty={false}
          emptyText=""
          onReload={status.reload}
        >
          {tab === 'profile' && (
            <ProfileScreen nick={nick} onNickChange={onNickChange} status={status.data} towns={towns.data} />
          )}
        </AsyncBoundary>

        {tab === 'town' && (
          <AsyncBoundary
            loading={towns.loading && towns.data === null}
            error={towns.error}
            empty={false}
            emptyText=""
            onReload={towns.reload}
          >
            <TownScreen nick={nick} towns={towns.data} />
          </AsyncBoundary>
        )}

        {tab === 'news' && (
          <AsyncBoundary
            loading={news.loading && news.data === null}
            error={news.error}
            empty={news.data !== null && news.data.length === 0}
            emptyText="Скоро здесь будут новости"
            onReload={news.reload}
          >
            <NewsScreen items={news.data} />
          </AsyncBoundary>
        )}
      </main>

      <nav className="tabs">
        <div className="tabs-inner">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>
    </>
  )
}
