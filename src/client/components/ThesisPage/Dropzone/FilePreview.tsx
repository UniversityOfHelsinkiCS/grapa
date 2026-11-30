import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import InsertLinkIcon from '@mui/icons-material/InsertLink'

import { FileData } from '@backend/validators/thesisResponse'

import Popup from '../../Common/Popup'
import RemovableChip from '../../Common/RemovableChip'

import {
  getAttachmentLinkProps,
  isStoredAttachment,
} from './attachmentLinkProps'

interface FilePreviewProps {
  file: File | FileData
  onDelete: () => void
  removeButtonId?: string
  isStudentView?: boolean
}

const FilePreview = ({
  file,
  onDelete,
  removeButtonId,
  isStudentView = false,
}: FilePreviewProps) => {
  const { t } = useTranslation()
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

  return (
    <>
      <RemovableChip
        icon={
          isStoredAttachment(file) && file.url ? (
            <InsertLinkIcon />
          ) : (
            <UploadFileIcon />
          )
        }
        variant="outlined"
        sx={{ maxWidth: 200 }}
        label={
          isStoredAttachment(file) ? (
            <Link {...getAttachmentLinkProps(file, isStudentView)}>
              {file.name}
            </Link>
          ) : (
            file.name
          )
        }
        removeLabel={`${t('removeButton')} ${file.name}`}
        removeButtonId={removeButtonId}
        removeButtonTestId="remove-appendix-button"
        onRemove={() => setDeleteDialogOpen(true)}
      />
      <Popup
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onSubmit={() => {
          setDeleteDialogOpen(false)
          onDelete()
        }}
        title={t('thesisForm:removeAppendixConfirmationTitle')}
        submitText={t('common:deleteButton')}
        submitColor="error"
        cancelText={t('common:cancelButton')}
      >
        {t('thesisForm:removeAppendixConfirmationContent', { name: file.name })}
      </Popup>
    </>
  )
}

export default FilePreview
