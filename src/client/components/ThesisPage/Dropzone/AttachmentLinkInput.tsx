import { useTranslation } from 'react-i18next'
import { Button, Stack, TextField } from '@mui/material'
import { InsertLink } from '@mui/icons-material'

import useAttachmentLink from './useAttachmentLink'

interface AttachmentLinkInputProps {
  id: string
  label: string
  onSubmit: (url: string) => void
  disabled?: boolean
}

const AttachmentLinkInput = ({
  id,
  label,
  onSubmit,
  disabled = false,
}: AttachmentLinkInputProps) => {
  const { t } = useTranslation()
  const link = useAttachmentLink(onSubmit)

  return (
    <Stack
      component="form"
      noValidate
      direction="row"
      sx={{ gap: 1, alignItems: 'flex-start' }}
      onSubmit={(event) => {
        event.preventDefault()
        link.submit()
      }}
    >
      <TextField
        id={id}
        label={label}
        fullWidth
        disabled={disabled}
        {...link.fieldProps}
      />
      <Button
        type="submit"
        variant="outlined"
        startIcon={<InsertLink />}
        disabled={disabled || link.isEmpty}
        sx={{ flexShrink: 0, mt: 1 }}
      >
        {t('thesisForm:addLink')}
      </Button>
    </Stack>
  )
}

export default AttachmentLinkInput
