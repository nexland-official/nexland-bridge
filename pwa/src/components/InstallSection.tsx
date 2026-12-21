import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

export function InstallSection(): ReactNode {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [showIosHint, setShowIosHint] = useState(false)

  useEffect(() => {
    const onPrompt = (event: Event): void => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    if (isIos() && !isStandalone()) setShowIosHint(true)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (isStandalone()) return null

  const install = (): void => {
    if (installEvent === null) return
    void installEvent.prompt().then(() => setInstallEvent(null))
  }

  return (
    <div className="card">
      <h2>Установить приложение</h2>
      {installEvent !== null ? (
        <>
          <p className="muted">Открывается как обычное приложение — с иконкой NexLand на домашнем экране.</p>
          <button type="button" className="button primary" onClick={install}>
            Установить
          </button>
        </>
      ) : showIosHint ? (
        <ol className="steps muted">
          <li>Откройте меню «Поделиться» в Safari</li>
          <li>Выберите «На экран “Домой”»</li>
          <li>Нажмите «Добавить»</li>
        </ol>
      ) : (
        <p className="muted">Установка доступна из меню браузера («Установить приложение» / «Добавить на главный экран»).</p>
      )}
    </div>
  )
}
