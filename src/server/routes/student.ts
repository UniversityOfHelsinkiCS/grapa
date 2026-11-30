import express from 'express'
import type {
  GraderData,
  ServerPostRequest,
  ServerMilestoneAttachmentRequest,
  ProgramOptions,
  ThesisData,
  User,
  StudyTrackData,
} from '../types.ts'
import { sequelize } from '../db/connection.ts'

import { EventLog, Thesis, Program } from '../db/models/index.ts'

import type { RequestWithUser } from '../types.ts'
import withStudyRight from '../middleware/withStudyRight.ts'
import { getPrimaryStudyTrackId } from '../util/studyTracks.ts'

import {
  getPaginatedTheses,
  createThesis,
  getSingleThesis,
} from '../services/thesisService.ts'

import ethesisUserHandler from '../middleware/ethesisUser.ts'
import parseFormDataJson from '../middleware/parseFormDataJson.ts'
import parseMultipartFormData, {
  parseMilestoneFile,
} from '../middleware/attachment.ts'
import {
  validateMilestone,
  validateThesisDataStudentMiddleware,
} from '../validators/thesis.ts'
import {
  StudentThesisSchema,
  PaginatedStudentThesesSchema,
} from '../validators/thesisResponse.ts'

import {
  handleAttachmentByLabel,
  saveMilestoneAttachment,
  deleteMilestoneAttachment,
  removeFile,
} from './thesisAttachmentHelpers.ts'

import { handleChangeEventLogs } from '../services/thesisHelpers.ts'

import { handleStatusChangeEmail } from '../services/thesisNotificationService.ts'

import { cleanThesisUserData } from '../services/thesisService.ts'
import { getProgram, getPrograms } from '../services/programService.ts'
import { fetchThesisById, updateThesis } from '../services/thesisService.ts'
import {
  getOwnActiveTheses,
  getStudentStudyRights,
} from '../services/studentService.ts'

import { deleteThesisAttachments } from './thesisAttachmentHelpers.ts'
import { QueryTypes, type Transaction } from 'sequelize'

import fs from 'fs'

const studentRouter = express.Router()

studentRouter.use(withStudyRight)

studentRouter.get('/programs', async (req: RequestWithUser, res: any) => {
  const language = (req.query.language ?? 'en') as string

  const studyRights = await getStudentStudyRights(req.user)

  const studyTracks = new Set(
    studyRights
      .map((studyright) => studyright.studyTrackId)
      .filter((track) => track)
  )

  const programsWithStudyRights = studyRights.map(
    (studyright) => studyright.programCode
  )

  const programs = await getPrograms(
    false,
    true,
    false,
    language,
    [],
    req.user.id
  )

  const result = programs
    .filter((program) => {
      return (
        program.options.allowStudentStartedProcess &&
        programsWithStudyRights.includes(program.id)
      )
    })
    .map((program) => {
      const filteredStudyTracks = program.studyTracks.filter(
        (studytrack: StudyTrackData) => studyTracks.has(studytrack.id)
      )

      if (filteredStudyTracks.length > 0) {
        return {
          ...program,
          studyTracks: filteredStudyTracks,
        }
      }
      return program
    })

  res.send(result)
})

studentRouter.get('/theses', async (req: RequestWithUser, res: any) => {
  const result = await getPaginatedTheses({
    ...req.query,
    currentUser: req.user,
    onlyAuthored: true,
    sortOrder: req.query.sortOrder as 'asc' | 'desc',
    sortBy: req.query.sortBy as string,
    departmentId: req.query.departmentId as string,
    status: req.query.status as string,

    programId: req.query.programId as string,
    language: req.query.language as string,
    limit: req.query.limit as string,
    offset: req.query.offset as string,
    missingSecondGrader: req.query.missingSecondGrader === 'true',
    missingSupervisor: req.query.missingSupervisor === 'true',
    lastMilestone: req.query.lastMilestone === 'true',
    ethesisReadyStudentStarted: req.query.ethesisReadyStudentStarted === 'true',
    hideStudentStartedEthesis: req.query.hideStudentStartedEthesis === 'true',
    isThesisLate: req.query.isThesisLate === 'true',
    isThesisVeryLate: req.query.isThesisVeryLate === 'true',
    hideUserProperties: true,
    requireStudentStartedProcess: true,
  })

  const safeData = PaginatedStudentThesesSchema.parse(result)
  return res.send(safeData)
})

studentRouter.get('/theses/:id', async (req: RequestWithUser, res: any) => {
  const { id } = req.params

  if (!id || typeof id !== 'string') {
    return res.status(400).send('Thesis ID is required')
  }

  const thesisData = await getSingleThesis(id, req.user, { onlyAuthored: true })
  cleanThesisUserData(thesisData)

  if (!thesisData.program.options.allowStudentStartedProcess) {
    res.status(401).send()
    return
  }

  const safeData = StudentThesisSchema.parse(thesisData)
  res.send(safeData)
})

const validateThesisDataStudent = async (
  thesisData: ThesisData,
  user: User
) => {
  if (!['DRAFT', 'SUGGESTED'].includes(thesisData.status)) {
    throw Error(
      "Student's cannot create theses with other statuses than DRAFT or SUGGESTED"
    )
  }

  if (!thesisData.authors.map((author: any) => author.id).includes(user.id)) {
    throw Error('Student must be an author in thesis')
  }

  if (thesisData.approvers?.length > 0) {
    throw Error("Student's cannot add approvers")
  }

  // if (thesisData.graders?.length > 0) {
  //   throw Error("Student's cannot add graders")
  // }

  if (thesisData.programId) {
    const programId: string = thesisData.programId
    const program = await getProgram(programId, 'fi')
    const userStudyRights = (await getStudentStudyRights(user)).map(
      (studyright) => studyright.programCode
    )

    if (program == null) {
      throw Error('Program id does not exist')
    }
    if (!userStudyRights.includes(programId)) {
      throw Error('User does not have a valid studyright in the program')
    }
    if (!program.options.allowStudentStartedProcess) {
      throw Error('Program is not allowing thesis submissions from students')
    }
  } else {
    throw Error('Program id is required')
  }
}

studentRouter.post(
  '/theses',
  ethesisUserHandler,
  parseMultipartFormData,
  parseFormDataJson,
  // @ts-expect-error the middleware updates the req object with the parsed JSON
  validateThesisDataStudentMiddleware,
  async (req: ServerPostRequest, res: any) => {
    const thesisData = req.body

    if (thesisData.studyTrackId && thesisData.programId) {
      const program = await Program.findByPk(thesisData.programId)
      const options = (program as any)?.options
      thesisData.studyTrackId =
        getPrimaryStudyTrackId(options, thesisData.studyTrackId) || undefined
    }

    try {
      await validateThesisDataStudent(thesisData, req.user)
    } catch {
      res.status(400).send('Thesis data not valid')
      return
    }

    // Restrict students from creating theses with other statuses than DRAFT or SUGGESTED
    if (!['DRAFT', 'SUGGESTED'].includes(thesisData.status)) {
      res
        .status(400)
        .send(
          "Student's cannot create theses with other statuses than DRAFT or SUGGESTED"
        )
      return
    }

    const theses = (await getOwnActiveTheses(req.user)).map(
      (thesis) => thesis.program_id
    )
    if (theses.includes(thesisData.programId)) {
      res
        .status(400)
        .send(
          "Student's cannot create more than one active thesis for studyright"
        )
      return
    }

    thesisData.graders = thesisData.supervisions
      .filter((s) => s.isPrimarySupervisor)
      .map((s) => {
        return {
          isPrimaryGrader: true,
          isExternal: false,
          user: s.user,
        }
      }) as unknown as GraderData[]

    const createdThesis = await sequelize.transaction(async (t) => {
      const newThesis = await createThesis(thesisData, t)

      await handleAttachmentByLabel(req, newThesis.id, 'researchPlan', t)
      await handleAttachmentByLabel(req, newThesis.id, 'waysOfWorking', t)

      await EventLog.create(
        {
          thesisId: newThesis.id,
          userId: req.user.id,
          type: 'THESIS_CREATED',
        },
        { transaction: t }
      )

      return newThesis.toJSON()
    })

    const safeData = StudentThesisSchema.parse(createdThesis)
    res.status(201).send(safeData)
  }
)

studentRouter.delete(
  '/theses/:id',
  ethesisUserHandler,
  // @ts-expect-error the user middleware updates the req object with user field
  async (req: ServerDeleteRequest, res) => {
    const deleteThesis = async (id: string, transaction: Transaction) => {
      await Thesis.destroy({ where: { id }, transaction })
    }

    const { id } = req.params

    //@ts-expect-error it only need isAdmin in this case
    const thesis = await fetchThesisById(id as string, {
      isAdmin: true,
    })

    if (!thesis) {
      res.status(404).send('Thesis not found')
      return
    }

    if (thesis.status != 'DRAFT') {
      res
        .status(401)
        .send("Student's cannot delete theses with other statuses than DRAFT")
      return
    }

    if (!(thesis.authors.filter((a) => a.id == req.user.id).length > 0)) {
      res.status(401).send("Student's cannot delete theses they did not author")
      return
    }

    await sequelize.transaction(async (t) => {
      await deleteThesisAttachments(id as string, t)
      await deleteThesis(id as string, t)

      await EventLog.create(
        {
          userId: req.user.id,
          type: 'THESIS_DELETED',
          data: thesis.toJSON(),
        },
        { transaction: t }
      )
    })

    res.status(204).send(`Deleted thesis with id ${id}`)
  }
)

studentRouter.put(
  '/theses/:id',
  ethesisUserHandler,
  parseMultipartFormData,
  parseFormDataJson,
  // @ts-expect-error the middleware updates the req object with the parsed JSON
  validateThesisDataStudentMiddleware,
  async (req: ServerPostRequest, res: any) => {
    const { id } = req.params
    const user = req.user

    // fetchThesisById checks user permissions for specific theses, but student routes
    // do the relevant checks by themselves, so isAdmin is just used to override those
    // checks
    //@ts-expect-error it only need isAdmin in this case
    const originalThesis = await fetchThesisById(id as string, {
      isAdmin: true,
    })

    if (!originalThesis) {
      res.status(404).send('Requested thesis not found')
      return
    }

    if (
      !originalThesis.authors.map((author) => author.id).includes(req.user.id)
    ) {
      res.status(401).send('Student must be an author in thesis')
      return
    }

    let thesisData = req.body
    let options = (originalThesis as any).program?.options

    if (thesisData.studyTrackId && thesisData.programId) {
      if (thesisData.programId !== originalThesis.programId) {
        const program = await Program.findByPk(thesisData.programId)
        options = (program as any)?.options
      }
      thesisData.studyTrackId =
        getPrimaryStudyTrackId(options, thesisData.studyTrackId) || undefined
    }

    // this is only to be used when making minor modifications to the original thesis from backend
    // and data used for the modification is validated separately!
    let bypassChecks = false

    // Enforce that milestones can only be changed when IN_PROGRESS
    if (originalThesis.status !== 'IN_PROGRESS') {
      thesisData.milestone = originalThesis.milestone
    }

    const isMilestoneUpdate =
      originalThesis.milestone != thesisData.milestone &&
      !isNaN(thesisData.milestone)

    const isIdleUpdate =
      originalThesis.isIdle !== thesisData.isIdle &&
      typeof thesisData.isIdle === 'boolean'

    const isTopicUpdate =
      originalThesis.status === 'IN_PROGRESS' &&
      originalThesis.topic !== thesisData.topic &&
      typeof thesisData.topic === 'string' &&
      thesisData.topic.trim().length > 0

    if (isMilestoneUpdate) {
      validateMilestone(
        thesisData.milestone,
        originalThesis.program?.options as ProgramOptions | undefined,
        originalThesis.milestoneVersion
      )
    }

    if (isMilestoneUpdate || isIdleUpdate || isTopicUpdate) {
      thesisData = {
        ...originalThesis,
        ...(isMilestoneUpdate && { milestone: thesisData.milestone }),
        ...(isIdleUpdate && { isIdle: thesisData.isIdle }),
        ...(isTopicUpdate && { topic: thesisData.topic }),
      } as any
      bypassChecks = true
    }

    if (!bypassChecks && originalThesis.status != 'DRAFT') {
      res
        .status(400)
        .send("Student's cannot modify theses with other statuses than DRAFT")
      return
    }

    if (!bypassChecks) {
      try {
        await validateThesisDataStudent(thesisData, user)
      } catch {
        res.status(400).send('Thesis data not valid')
        return
      }
    }

    if (thesisData.status == 'SUGGESTED') {
      const theses = (await getOwnActiveTheses(req.user)).map(
        (thesis) => thesis.program_id
      )
      if (theses.includes(thesisData.programId)) {
        res
          .status(400)
          .send(
            "Student's cannot create more than one active thesis for studyright"
          )
        return
      }
    }

    if (!bypassChecks && ['DRAFT', 'SUGGESTED'].includes(thesisData.status)) {
      thesisData.graders = thesisData.supervisions
        .filter((s) => s.isPrimarySupervisor)
        .map((s) => {
          return {
            isPrimaryGrader: true,
            isExternal: false,
            user: s.user,
          }
        }) as unknown as GraderData[]
    }

    let updatedThesis
    await sequelize.transaction(async (t) => {
      await updateThesis(id as string, thesisData, t)

      // Milestone, idle and topic updates must not touch the files, which
      // students may only change while the thesis is a draft
      if (!bypassChecks) {
        await handleAttachmentByLabel(req, id as string, 'researchPlan', t)
        await handleAttachmentByLabel(req, id as string, 'waysOfWorking', t)
      }

      //@ts-expect-error it only need isAdmin in this case
      updatedThesis = await fetchThesisById(id as string, { isAdmin: true }, t)

      await handleChangeEventLogs(originalThesis, updatedThesis, req.user, t)
      await handleStatusChangeEmail(
        originalThesis,
        updatedThesis,
        req.user,
        thesisData.message
      )
    })

    const safeData = StudentThesisSchema.parse(updatedThesis)
    res.send(safeData)
  }
)

studentRouter.post(
  '/theses/:id/milestone-attachment',
  ethesisUserHandler,
  parseMilestoneFile,
  async (req: ServerMilestoneAttachmentRequest, res: any) => {
    //@ts-expect-error it only need isAdmin in this case
    const thesis = await fetchThesisById(req.params.id as string, {
      isAdmin: true,
    })

    if (!thesis) {
      removeFile(req.file?.filename)
      res.status(404).send('Requested thesis not found')
      return
    }
    if (!thesis.authors.some((author) => author.id === req.user.id)) {
      removeFile(req.file?.filename)
      res.status(401).send('Student must be an author in thesis')
      return
    }

    await saveMilestoneAttachment(thesis, req.file, req.body?.url)
    res.status(204).send()
  }
)

studentRouter.delete(
  '/theses/:id/milestone-attachment/:attachmentId',
  ethesisUserHandler,
  async (req: RequestWithUser, res: any) => {
    //@ts-expect-error it only need isAdmin in this case
    const thesis = await fetchThesisById(req.params.id as string, {
      isAdmin: true,
    })

    if (!thesis) {
      res.status(404).send('Requested thesis not found')
      return
    }
    if (!thesis.authors.some((author) => author.id === req.user.id)) {
      res.status(401).send('Student must be an author in thesis')
      return
    }

    await deleteMilestoneAttachment(thesis, req.params.attachmentId as string)
    res.status(204).send()
  }
)

studentRouter.get('/attachments/:filename', async (req, res) => {
  const PATH_TO_FOLDER = '/opt/app-root/src/uploads/'

  const { filename } = req.params
  const user = req.user as unknown as User
  if (!filename) {
    res.status(404).send()
    return
  }

  const metadataQuery = await sequelize.query(
    {
      query: `select A.file_name, A.original_name from attachments A left join authors T on T.thesis_id = A.thesis_id where A.file_name = ? and T.user_id = ? limit 1;`,
      values: [filename, user.id],
    },
    { raw: true, type: QueryTypes.SELECT }
  )

  if (!metadataQuery || metadataQuery.length == 0) {
    res.status(404).send()
    return
  }

  const metadata = metadataQuery[0] as unknown as {
    file_name: string
    original_name: string
  }

  try {
    const file_path = `${PATH_TO_FOLDER}${metadata.file_name}`
    const stat = fs.statSync(file_path)
    const file = fs.createReadStream(file_path)

    res.setHeader('Content-Length', stat.size)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=${metadata.original_name.replace(/,/g, '')}`
    )
    file.pipe(res)
  } catch {
    res.status(500)
    res.send('Internal Server Error')
  }
})

export default studentRouter
