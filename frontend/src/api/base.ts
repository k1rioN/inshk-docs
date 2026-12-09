import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

/** Значение cookie csrftoken, которую ставит Django (GET /api/v1/auth/csrf/). */
function csrfToken(): string | undefined {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith('csrftoken='))
    ?.split('=')[1]
}

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Базовый API-слайс. Эндпоинты генерируются из OpenAPI (pnpm api:gen)
 * в src/api/generated.ts и подмешиваются через injectEndpoints.
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: '/',
    credentials: 'same-origin',
    prepareHeaders: (headers, { type, arg }) => {
      const method = typeof arg === 'object' && arg && 'method' in arg ? String(arg.method).toUpperCase() : 'GET'
      if (type === 'mutation' || UNSAFE.has(method)) {
        const token = csrfToken()
        if (token) headers.set('X-CSRFToken', token)
      }
      return headers
    },
  }),
  endpoints: () => ({}),
})
