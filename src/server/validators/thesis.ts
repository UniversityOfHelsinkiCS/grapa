import type { NextFunction } from 'express'
import type {
  ProgramOptions,
  ServerPostRequest,
  ServerPutRequest,
  ThesisData,
} from '../types.ts'
import { uniqBy } from 'lodash-es'
import CustomValidationError from '../errors/ValidationError.ts'
import { getTotalPercentage } from '../services/thesisHelpers.ts'
import { Program } from '../db/models/index.ts'
import { VALID_THESIS_STATUSES } from '../../config.ts'
import { getMilestoneCount } from '../../shared/utils/thesisUtils.ts'
import {
  isAttachmentLink,
  isValidAttachmentUrl,
} from '../../shared/utils/attachmentLinks.ts'

const validateUser = (user: any) => {
  if (!user) {
    throw new CustomValidationError('User is required', {
      user,
    })
  }
  if (!user.id) {
    throw new CustomValidationError('User id is required', {
      id: ['User id is required'],
    })
  }
  if (!user.firstName) {
    throw new CustomValidationError('First name is required', {
      firstName: ['First name is required'],
    })
  }
  if (!user.lastName) {
    throw new CustomValidationError('Last name is required', {
      lastName: ['Last name is required'],
    })
  }
  if (!user.username) {
    throw new CustomValidationError('Username is required', {
      username: ['Username is required'],
    })
  }
}

const validateExtUser = (user: any) => {
  if (!user.firstName) {
    throw new CustomValidationError('First name is required', {
      firstName: ['First name is required'],
    })
  }
  if (!user.lastName) {
    throw new CustomValidationError('Last name is required', {
      lastName: ['Last name is required'],
    })
  }
  if (!user.email) {
    throw new CustomValidationError('Email is required', {
      email: ['Email is required'],
    })
  }
  if (!user.affiliation) {
    throw new CustomValidationError('Affiliation is required', {
      affiliation: ['Affiliation is required'],
    })
  }
}

export const thesisDataValidator = async (
  thesisData: ThesisData,
  files: {
    researchPlan?: Express.Multer.File[]
    waysOfWorking?: Express.Multer.File[]
  },
  options: { isStudent?: boolean } = {}
) => {
  if (!VALID_THESIS_STATUSES.includes(thesisData.status)) {
    throw new CustomValidationError('Thesis status is not a valid value', {
      status: ['Thesis status is not a valid value'],
    })
  }

  if (!thesisData.programId) {
    throw new CustomValidationError('Program is required', {
      programId: ['Program is required'],
    })
  }

  const program = await Program.findByPk(thesisData.programId)
  const programOptions = program?.options || {}

  if (!thesisData.topic) {
    throw new CustomValidationError('Thesis title is required', {
      topic: ['Thesis topic is required'],
    })
  }

  if (!thesisData.supervisions) {
    throw new CustomValidationError('Supervisors field cannot be omitted', {
      supervisions: ['Supervisors field cannot be omitted'],
    })
  }

  if (
    !programOptions?.allowThesisWithoutSupervisor &&
    !programOptions?.supervisorOptional
  ) {
    if (!thesisData.supervisions || thesisData.supervisions.length === 0) {
      throw new CustomValidationError('At least one supervision is required', {
        supervisions: ['At least one supervision is required'],
      })
    }
  }

  const uniqueSupervisions = uniqBy(
    thesisData.supervisions,
    (sup) => sup.user?.email
  )
  if (uniqueSupervisions.length !== thesisData.supervisions.length) {
    throw new CustomValidationError('Supervisors must be unique', {
      supervisions: ['Supervisors must be unique'],
    })
  }

  thesisData.supervisions.forEach(({ user, isExternal }) => {
    if (isExternal) {
      validateExtUser(user)
    } else {
      validateUser(user)
    }
  })

  const thesisPrimarySupervisors = thesisData.supervisions.filter(
    (supervision) => supervision.isPrimarySupervisor
  )
  if (!programOptions?.allowThesisWithoutSupervisor) {
    if (
      thesisData.supervisions.length > 0 ||
      !programOptions?.supervisorOptional
    ) {
      if (thesisPrimarySupervisors.length === 0) {
        throw new CustomValidationError('Primary supervisor is required', {
          supervisions: ['Primary supervisor is required'],
        })
      }
    }
  }
  if (thesisPrimarySupervisors.length > 1) {
    throw new CustomValidationError('Only one primary supervisor is allowed', {
      supervisions: ['Only one primary supervisor is allowed'],
    })
  }

  if (!thesisData.authors || thesisData.authors.length === 0) {
    throw new CustomValidationError('At least one author is required', {
      authors: ['At least one author is required'],
    })
  }

  if (thesisData.authors.length > 5) {
    throw new CustomValidationError('Maximum 5 authors are allowed', {
      authors: ['Maximum 5 authors are allowed'],
    })
  }

  thesisData.authors.forEach((author) => {
    validateUser(author)
  })

  if (!options.isStudent) {
    const hasSupervisors =
      thesisData.supervisions && thesisData.supervisions.length > 0
    const gradersRequired =
      hasSupervisors || !programOptions?.supervisorOptional

    if (gradersRequired) {
      if (!thesisData.graders || thesisData.graders.length === 0) {
        throw new CustomValidationError('At least one grader is required', {
          graders: ['At least one grader is required'],
        })
      }
    }

    const hasGraders = thesisData.graders && thesisData.graders.length > 0

    if (hasGraders && thesisData.graders.length > 5) {
      throw new CustomValidationError('Maximum 5 graders are allowed', {
        graders: ['Maximum 5 graders are allowed'],
      })
    }

    if (hasGraders) {
      const uniqueGraders = uniqBy(
        thesisData.graders,
        (grader) => grader.user?.email
      )

      if (uniqueGraders.length !== thesisData.graders.length) {
        throw new CustomValidationError('Graders must be unique', {
          graders: ['Graders must be unique'],
        })
      }

      thesisData.graders.forEach(({ user, isExternal }) => {
        if (isExternal) {
          validateExtUser(user)
        } else {
          validateUser(user)
        }
      })

      // primary grader must be set
      if (!thesisData.graders.some((grader) => grader.isPrimaryGrader)) {
        throw new CustomValidationError('Primary grader must be set', {
          graders: ['Primary grader must be set'],
        })
      }

      if (
        thesisData.graders.length > 1 &&
        thesisData.graders.every((grader) => grader.isPrimaryGrader)
      ) {
        throw new CustomValidationError('Only one primary grader is allowed', {
          graders: ['Only one primary grader is allowed'],
        })
      }

      const primaryGrader = thesisData.graders.find(
        (grader) => grader.isPrimaryGrader
      )
      if (primaryGrader && primaryGrader.isExternal) {
        throw new CustomValidationError(
          'Primary grader cannot be an external user',
          {
            graders: ['Primary grader cannot be an external user'],
          }
        )
      }
    }
  }

  // sum of supervision percentages must add up to 100
  if (!programOptions?.allowThesisWithoutSupervisor) {
    if (
      thesisData.supervisions.length > 0 ||
      !programOptions?.supervisorOptional
    ) {
      const totalPercentage = getTotalPercentage(thesisData.supervisions)
      if (totalPercentage !== 100) {
        throw new CustomValidationError(
          'Supervision percentages must add up to 100',
          { supervisions: ['Supervision percentages must add up to 100'] }
        )
      }
    }
  }

  const researchPlanFile = files.researchPlan
    ? files.researchPlan[0]
    : thesisData.researchPlan
  if (!researchPlanFile) {
    throw new CustomValidationError('Research plan is required', {
      researchPlan: ['Research plan is required'],
    })
  }

  for (const label of ['researchPlan', 'waysOfWorking'] as const) {
    const value = thesisData[label]
    if (isAttachmentLink(value) && !isValidAttachmentUrl(value.url)) {
      throw new CustomValidationError('Link must be a valid http(s) URL', {
        [label]: ['Link must be a valid http(s) URL'],
      })
    }
  }

  if (!thesisData.startDate) {
    throw new CustomValidationError('Start date is required', {
      startDate: ['Start date is required'],
    })
  }

  if (!thesisData.targetDate) {
    throw new CustomValidationError('Target date is required', {
      targetDate: ['Target date is required'],
    })
  }

  if (thesisData.startDate > thesisData.targetDate) {
    throw new CustomValidationError('Start date must be before target date', {
      startDate: ['Start date must be before target date'],
      targetDate: ['Start date must be before target date'],
    })
  }

  const seminarSupervisionRequired = Boolean(programOptions?.seminar)
  const allowMultipleSeminarResponsibles = Boolean(
    programOptions?.allowMultipleSeminarResponsibles
  )
  const waysOfWorkingRequired = Boolean(programOptions?.waysOfWorkingRequired)
  const hasWaysOfWorkingFile =
    files?.waysOfWorking?.length > 0 || Boolean(thesisData.waysOfWorking)

  if (waysOfWorkingRequired && !hasWaysOfWorkingFile) {
    throw new CustomValidationError('Ways of working is required', {
      waysOfWorking: ['Ways of working is required'],
    })
  }

  if (waysOfWorkingRequired && !thesisData.waysOfWorkingValidUntil) {
    throw new CustomValidationError('Ways of working valid until is required', {
      waysOfWorkingValidUntil: ['Ways of working valid until is required'],
    })
  }

  const seminarSupervisions = thesisData.seminarSupervisions ?? []

  if (seminarSupervisionRequired && seminarSupervisions.length === 0) {
    throw new CustomValidationError(
      'At least one seminar supervision is required',
      {
        seminarSupervisions: ['At least one seminar supervision is required'],
      }
    )
  }

  if (!allowMultipleSeminarResponsibles && seminarSupervisions.length > 1) {
    throw new CustomValidationError(
      'Exactly one seminar supervisor is allowed',
      {
        seminarSupervisions: ['Exactly one seminar supervisor is allowed'],
      }
    )
  }

  if (seminarSupervisions.length === 1) {
    const seminarSupervision = seminarSupervisions[0]

    if (seminarSupervision.isExternal) {
      throw new CustomValidationError(
        'Seminar supervisor cannot be an external user',
        {
          seminarSupervisions: [
            'Seminar supervisor cannot be an external user',
          ],
        }
      )
    }

    validateUser(seminarSupervision.user)
  }
}

/**
 * A thesis' milestone is the number of completed milestones, so it must be
 * between 0 and the milestone count of the program's milestone version.
 * Validate only when the milestone changes, so that theses whose program
 * later loses milestones can still be edited.
 */
export const validateMilestone = (
  milestone: unknown,
  programOptions: ProgramOptions | null | undefined,
  milestoneVersion: number | null | undefined
) => {
  if (milestone == null) return

  const milestoneCount =
    getMilestoneCount(programOptions, milestoneVersion) ?? 0

  if (
    !Number.isInteger(milestone) ||
    (milestone as number) < 0 ||
    (milestone as number) > milestoneCount
  ) {
    throw new CustomValidationError('Milestone is out of range', {
      milestone: [`Milestone must be between 0 and ${milestoneCount}`],
    })
  }
}

export const validateThesisDataMiddleware = async (
  req: ServerPostRequest | ServerPutRequest,
  _: Express.Response,
  next: NextFunction
) => {
  try {
    await thesisDataValidator(req.body, req.files)
    next()
  } catch (error) {
    next(error)
  }
}

export const validateThesisDataStudentMiddleware = async (
  req: ServerPostRequest | ServerPutRequest,
  _: Express.Response,
  next: NextFunction
) => {
  try {
    await thesisDataValidator(req.body, req.files, {
      isStudent: true,
    })
    next()
  } catch (error) {
    next(error)
  }
}
