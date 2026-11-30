import { ChangeEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isValidAttachmentUrl } from '../../../../shared/utils/attachmentLinks'

const useAttachmentLink = (onSubmit: (url: string) => void) => {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')
  const [invalid, setInvalid] = useState(false)

  const reset = () => {
    setUrl('')
    setInvalid(false)
  }

  const submit = () => {
    const trimmed = url.trim()
    if (!isValidAttachmentUrl(trimmed)) {
      setInvalid(true)
      return false
    }

    reset()
    onSubmit(trimmed)
    return true
  }

  return {
    isEmpty: !url.trim(),
    submit,
    reset,
    fieldProps: {
      type: 'url',
      placeholder: 'https://',
      value: url,
      error: invalid,
      helperText: invalid ? t('formErrors:attachmentLink') : undefined,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        setUrl(event.target.value)
        setInvalid(false)
      },
    },
  }
}

export default useAttachmentLink
