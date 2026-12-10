import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  getEmployeeTitles,
  normalizeEmployeeTitlesPayload,
  thesesToCsv,
} from './thesisHelpers'
import type { ThesisData } from '../types'

describe('getEmployeeTitles', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns empty titles when the employee gateway returns a non-array object', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ message: 'unexpected payload' }),
    } as unknown as Response)

    const result: any = await getEmployeeTitles('test-user')

    expect(result).toEqual({ username: 'test-user', titles: [] })
  })

  it('maps a wrapped data array returned by the employee gateway payload', () => {
    const result: any = normalizeEmployeeTitlesPayload(
      {
        data: [
          {
            username: 'test-user',
            titles: [{ fi: 'professori', en: 'Professor', sv: 'professor' }],
          },
        ],
      },
      'test-user'
    )

    expect(result).toEqual({
      username: 'test-user',
      titles: [{ fi: 'professori', en: 'Professor', sv: 'professor' }],
    })
  })
})

describe('thesesToCsv', () => {
  it('includes seminar instructors in their own column', () => {
    const thesis = {
      programId: 'KH50_005',
      topic: 'Test thesis',
      status: 'IN_PROGRESS',
      startDate: '2026-01-01',
      authors: [],
      approvers: [],
      graders: [],
      supervisions: [
        {
          user: { firstName: 'Sanna', lastName: 'Supervisor' },
          percentage: 100,
          isExternal: false,
          isPrimarySupervisor: true,
        },
      ],
      seminarSupervisions: [
        { user: { firstName: 'Aino', lastName: 'Seminar' }, isExternal: false },
        { user: { firstName: 'Eero', lastName: 'Leader' }, isExternal: false },
      ],
    } as unknown as ThesisData

    const [headerLine, rowLine] = thesesToCsv([thesis])
      .replace('\uFEFF', '')
      .split('\n')
    const headers = headerLine.split(',')
    const seminarIndex = headers.indexOf('Seminar instructors')

    expect(seminarIndex).toBe(headers.indexOf('Supervision Percentages') + 1)
    expect(rowLine).toContain('"Seminar Aino, Leader Eero"')
    expect(rowLine).toContain('Supervisor Sanna')
  })

  it('writes one row per supervision with its own percentage', () => {
    const base = {
      programId: 'KH50_005',
      status: 'COMPLETED',
      startDate: '2025-01-01',
      targetDate: '2026-05-31',
      authors: [] as unknown[],
      approvers: [] as unknown[],
      graders: [] as unknown[],
      seminarSupervisions: [] as unknown[],
    }
    const theses = [
      {
        ...base,
        id: 'thesis-1',
        topic: 'Shared thesis',
        supervisions: [
          {
            user: {
              firstName: 'Sanna',
              lastName: 'Supervisor',
              email: 'sanna@example.com',
            },
            percentage: 60,
            isExternal: false,
            isPrimarySupervisor: true,
          },
          {
            user: {
              firstName: 'Olli',
              lastName: 'Other',
              email: 'olli@example.com',
            },
            percentage: 40,
            isExternal: false,
            isPrimarySupervisor: false,
          },
        ],
      },
      {
        ...base,
        id: 'thesis-2',
        topic: 'Unsupervised thesis',
        supervisions: [],
      },
    ] as unknown as ThesisData[]

    const [headerLine, ...rowLines] = thesesToCsv(
      theses,
      'fi',
      false,
      'supervision'
    )
      .replace('\uFEFF', '')
      .split('\n')
    const headers = headerLine.split(',')
    const rows = rowLines.map((line) => line.split(','))
    const col = (row: string[], header: string) => row[headers.indexOf(header)]

    expect(headers).not.toContain('Supervisors')
    expect(headers).not.toContain('Supervision Percentages')
    expect(headers).toContain('Target/Completion Date')
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => col(row, 'Thesis ID'))).toEqual([
      'thesis-1',
      'thesis-1',
      'thesis-2',
    ])
    expect(rows.map((row) => col(row, 'Supervisor'))).toEqual([
      'Supervisor Sanna',
      'Other Olli',
      '',
    ])
    expect(rows.map((row) => col(row, 'Supervisor Email'))).toEqual([
      'sanna@example.com',
      'olli@example.com',
      '',
    ])
    expect(rows.map((row) => col(row, 'Supervision Percentage'))).toEqual([
      '60',
      '40',
      '',
    ])
  })

  it('lists supervision percentages in the same order as supervisors', () => {
    const thesis = {
      programId: 'KH50_005',
      topic: 'Shared thesis',
      status: 'IN_PROGRESS',
      startDate: '2026-01-01',
      authors: [],
      approvers: [],
      graders: [],
      seminarSupervisions: [],
      supervisions: [
        {
          user: { firstName: 'Sanna', lastName: 'Supervisor' },
          percentage: 70,
        },
        { user: { firstName: 'Olli', lastName: 'Other' }, percentage: 30 },
      ],
    } as unknown as ThesisData

    const [headerLine, rowLine] = thesesToCsv([thesis])
      .replace('\uFEFF', '')
      .split('\n')
    const headers = headerLine.split(',')

    expect(headers.indexOf('Supervision Percentages')).toBe(
      headers.indexOf('Supervisors') + 1
    )
    expect(headers).not.toContain('Thesis ID')
    expect(headers).not.toContain('Supervision Percentage')
    expect(rowLine).toContain('"Supervisor Sanna, Other Olli","70, 30"')
  })
})
