export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message)
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url)
  } catch (error) {
    throw new ApiError('Сеть недоступна', null)
  }
  if (!res.ok) throw new ApiError(`Ошибка ${res.status}`, res.status)
  return (await res.json()) as T
}

export const fetchStatus = (): Promise<import('./types.js').ServerStatus> =>
  fetchJson('/api/status')
export const fetchTowns = (): Promise<import('./types.js').TownsPayload> =>
  fetchJson('/api/towns')
export const fetchNews = (): Promise<import('./types.js').NewsPayload> =>
  fetchJson('/api/news')
