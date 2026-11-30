import { FileData } from '@backend/validators/thesisResponse'

import { BASE_PATH } from '../../../../config'

export const getAttachmentLinkProps = (
  file: FileData,
  isStudentView = false
) =>
  file.url
    ? { href: file.url, target: '_blank', rel: 'noopener noreferrer' }
    : {
        href: `${BASE_PATH}/api/${isStudentView ? 'student/' : ''}attachments/${file.filename}`,
      }

export const isStoredAttachment = (
  file: File | FileData | null | undefined
): file is FileData => file != null && !(file instanceof Blob)
