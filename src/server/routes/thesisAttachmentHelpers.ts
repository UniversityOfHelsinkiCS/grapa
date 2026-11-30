import type { Transaction } from 'sequelize'
import fs from 'fs'

import { Attachment, Program, Thesis } from '../db/models/index.ts'
import type {
  ProgramOptions,
  ServerPostRequest,
  ServerPutRequest,
} from '../types.ts'
import CustomValidationError from '../errors/ValidationError.ts'
import CustomNotFoundError from '../errors/NotFoundError.ts'
import { sequelize } from '../db/connection.ts'
import { MAX_MILESTONE_ATTACHMENTS } from '../../config.ts'
import { getMilestoneCount } from '../../shared/utils/thesisUtils.ts'
import {
  isAttachmentLink,
  isValidAttachmentUrl,
} from '../../shared/utils/attachmentLinks.ts'
import logger from '../util/logger.ts'

const PATH_TO_FOLDER = '/opt/app-root/src/uploads/'

export const removeFile = (filename?: string | null) => {
  if (!filename) return

  try {
    fs.unlinkSync(`${PATH_TO_FOLDER}${filename}`)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.error(`Failed to remove file ${filename}: ${error}`)
    }
  }
}

const assertLinksAllowed = (options: ProgramOptions | undefined) => {
  if (!options?.allowAttachmentLinks) {
    throw new CustomValidationError(
      'Links are not allowed for this program',
      {}
    )
  }
}

type LabelAttachmentData = {
  filename: string | null
  originalname: string
  mimetype: string | null
  url: string | null
}

export const handleAttachmentByLabel = async (
  req: ServerPostRequest | ServerPutRequest,
  thesisId: string,
  label: 'researchPlan' | 'waysOfWorking',
  transaction: Transaction
) => {
  const newFile = req.files[label] ? req.files[label][0] : null
  const fileMetadataFromClient = req.body[label]
  const where = { thesisId, label }

  const existingAttachment = await Attachment.findOne({ where, transaction })

  let data: LabelAttachmentData | undefined
  if (newFile) {
    data = {
      filename: newFile.filename,
      originalname: newFile.originalname,
      mimetype: newFile.mimetype,
      url: null,
    }
  } else if (
    isAttachmentLink(fileMetadataFromClient) &&
    isValidAttachmentUrl(fileMetadataFromClient.url) &&
    fileMetadataFromClient.url !== existingAttachment?.url
  ) {
    // Checked only for changed links, so saved links stay when the option is turned off
    const program = await Program.findByPk(req.body.programId, { transaction })
    assertLinksAllowed(program?.options as ProgramOptions | undefined)

    const { url } = fileMetadataFromClient
    data = { url, originalname: url, filename: null, mimetype: null }
  }

  if (data && existingAttachment) {
    await Attachment.update(data, { where, transaction })
  } else if (data) {
    await Attachment.create({ ...data, ...where }, { transaction })
  } else if (!fileMetadataFromClient && existingAttachment) {
    await Attachment.destroy({ where, transaction })
  } else {
    // The client sends back the metadata of an unchanged file or link
    return
  }

  if (existingAttachment) {
    transaction.afterCommit(() => removeFile(existingAttachment.filename))
  }
}

export const deleteThesisAttachments = async (
  thesisId: string,
  t: Transaction
) => {
  const existingAttachments = await Attachment.findAll({
    where: { thesisId },
  })

  await Attachment.destroy({
    where: { thesisId },
    transaction: t,
  })

  t.afterCommit(() =>
    existingAttachments.forEach((attachment) => removeFile(attachment.filename))
  )
}

const getActiveMilestoneWhere = (thesis: Thesis) => {
  const options = thesis.program?.options as ProgramOptions | undefined
  const milestoneCount = getMilestoneCount(options, thesis.milestoneVersion)
  const activeMilestone = (thesis.milestone ?? 0) + 1

  if (
    !options?.allowMilestoneAttachments ||
    thesis.status !== 'IN_PROGRESS' ||
    !milestoneCount ||
    activeMilestone < 1 ||
    activeMilestone > milestoneCount
  ) {
    throw new CustomValidationError(
      'Milestone files can only be changed for the milestone being worked on',
      {}
    )
  }

  return { thesisId: thesis.id, label: 'milestone', milestone: activeMilestone }
}

const toMilestoneAttachment = (
  thesis: Thesis,
  file: Express.Multer.File | undefined,
  url: unknown
) => {
  if (!file && url !== undefined) {
    assertLinksAllowed(thesis.program?.options as ProgramOptions | undefined)
    if (!isValidAttachmentUrl(url)) {
      throw new CustomValidationError('Link must be a valid http(s) URL', {})
    }
    return { url, originalname: url }
  }

  if (file?.mimetype !== 'application/pdf') {
    throw new CustomValidationError('A PDF file is required', {})
  }
  return {
    filename: file.filename,
    originalname: file.originalname,
    mimetype: file.mimetype,
  }
}

export const saveMilestoneAttachment = async (
  thesis: Thesis,
  file: Express.Multer.File | undefined,
  url: unknown
) => {
  try {
    const where = getActiveMilestoneWhere(thesis)
    const attachment = toMilestoneAttachment(thesis, file, url)

    await sequelize.transaction(async (transaction) => {
      await Thesis.findByPk(thesis.id, {
        attributes: ['id'],
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      const count = await Attachment.count({ where, transaction })
      if (count >= MAX_MILESTONE_ATTACHMENTS) {
        throw new CustomValidationError(
          `A milestone can have at most ${MAX_MILESTONE_ATTACHMENTS} files`,
          {}
        )
      }

      await Attachment.create({ ...where, ...attachment }, { transaction })
    })
  } catch (error) {
    removeFile(file?.filename)
    throw error
  }
}

export const deleteMilestoneAttachment = async (thesis: Thesis, id: string) => {
  const existing = await Attachment.findOne({
    where: { ...getActiveMilestoneWhere(thesis), id },
  })

  if (!existing) {
    throw new CustomNotFoundError('Milestone attachment not found')
  }

  await existing.destroy()
  removeFile(existing.filename)
}
