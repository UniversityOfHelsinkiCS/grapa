import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, TextField } from '@mui/material'
import { InsertLink } from '@mui/icons-material'

import Popup from '../../Common/Popup'
import useAttachmentLink from '../Dropzone/useAttachmentLink'

interface MilestoneLinkButtonProps {
  onSubmit: (url: string) => void
  disabled?: boolean
}

const MilestoneLinkButton = ({
  onSubmit,
  disabled = false,
}: MilestoneLinkButtonProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const link = useAttachmentLink(onSubmit)

  const close = () => {
    setOpen(false)
    link.reset()
  }

  const submit = () => {
    if (link.submit()) setOpen(false)
  }

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        startIcon={<InsertLink />}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {t('thesisForm:addLink')}
      </Button>
      <Popup
        open={open}
        onClose={close}
        title={t('thesisForm:addLink')}
        fullWidth
        maxWidth="xs"
        cancelText={t('cancelButton')}
        submitText={t('thesisForm:addLink')}
        submitDisabled={link.isEmpty}
        onSubmit={submit}
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label={t('progressView:link')}
            {...link.fieldProps}
          />
        </form>
      </Popup>
    </>
  )
}

export default MilestoneLinkButton
