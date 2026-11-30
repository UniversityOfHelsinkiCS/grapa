import { describe, it, expect, vi, beforeEach } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'

import initializeI18n from '../../../util/il18n'
import MilestoneLinkButton from './MilestoneLinkButton'

describe('MilestoneLinkButton', () => {
  const onSubmit = vi.fn()

  beforeEach(() => {
    onSubmit.mockReset()
    void initializeI18n()
    render(<MilestoneLinkButton onSubmit={onSubmit} />)
  })

  const openDialog = async () => {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Lisää linkki' }))
    return {
      user,
      dialog: screen.getByRole('dialog', { name: 'Lisää linkki' }),
    }
  }

  it('adds the given link from the dialog', async () => {
    const { user, dialog } = await openDialog()

    await user.type(screen.getByLabelText('Linkki'), 'https://example.com/plan')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lisää linkki' })
    )

    expect(onSubmit).toHaveBeenCalledWith('https://example.com/plan')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
  })

  it('adds the link when the form is submitted with enter', async () => {
    const { user } = await openDialog()

    await user.type(
      screen.getByLabelText('Linkki'),
      'https://example.com/plan{Enter}'
    )

    expect(onSubmit).toHaveBeenCalledWith('https://example.com/plan')
  })

  it('keeps the dialog open for a link that is not http(s)', async () => {
    const { user, dialog } = await openDialog()

    await user.type(
      screen.getByLabelText('Linkki'),
      'javascript:alert(1){Enter}'
    )

    expect(onSubmit).not.toHaveBeenCalled()
    expect(dialog).toBeInTheDocument()
    expect(screen.getByLabelText('Linkki')).toHaveAttribute(
      'aria-invalid',
      'true'
    )
  })
})
