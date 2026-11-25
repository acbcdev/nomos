import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App'

test('presenta Nomos y su propósito al iniciar', () => {
  render(<App />)

  expect(screen.getByRole('heading', { level: 1, name: 'Nomos' })).toBeVisible()
  expect(screen.getByText('Gestiona la operación de tu negocio y tu equipo.')).toBeVisible()
})
