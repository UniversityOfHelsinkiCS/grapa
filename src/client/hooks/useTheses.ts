import { useQuery } from '@tanstack/react-query'
import {
  ThesisData,
  ThesisStatisticsResponse,
} from '@backend/validators/thesisResponse'

import apiClient from '../util/apiClient'
import { useTranslation } from 'react-i18next'

interface UsePaginatedThesesParams {
  order: { sortBy?: string; sortOrder?: 'asc' | 'desc' }
  programId?: string
  studyTrackId?: string
  departmentId?: string

  status?: string | string[]
  onlyAuthored?: boolean
  onlySupervised: boolean
  onlySeminarSupervised?: boolean
  offset: number
  limit: number
  useStudentApi?: boolean
  search?: string
  milestone?: string | number
  missingSecondGrader?: boolean
  missingSupervisor?: boolean
  lastMilestone?: boolean
  ethesisReadyStudentStarted?: boolean
  hideStudentStartedEthesis?: boolean
  isThesisLate?: boolean
  isThesisVeryLate?: boolean
  onlyCurrent?: boolean
}

export const usePaginatedTheses = (params: UsePaginatedThesesParams) => {
  const { i18n } = useTranslation()
  const { language } = i18n

  const queryKey = [
    'theses',
    params.onlyAuthored,
    params.onlySupervised,
    params.onlySeminarSupervised,
    params.offset,
    params.limit,
    params.programId,
    params.studyTrackId,
    params.departmentId,
    params.status,

    params.order.sortBy,
    params.order.sortOrder,
    params.search,
    params.milestone,
    params.missingSecondGrader,
    params.missingSupervisor,
    params.lastMilestone,
    params.ethesisReadyStudentStarted,
    params.hideStudentStartedEthesis,
    params.isThesisLate,
    params.isThesisVeryLate,
    params.onlyCurrent,
    language,
    params.useStudentApi,
  ]

  const queryFn = async (): Promise<{
    theses: ThesisData[]
    totalCount: number
    availableMilestones?: number[]
    availableActionNeeded?: Record<string, boolean>
  }> => {
    const endpoint = params.useStudentApi
      ? '/student/theses'
      : '/theses/paginate'
    const { data } = await apiClient.get(endpoint, {
      params: {
        onlyAuthored: params.onlyAuthored,
        onlySupervised: params.onlySupervised,
        onlySeminarSupervised: params.onlySeminarSupervised,
        offset: params.offset,
        limit: params.limit,
        programId: params.programId,
        studyTrackId: params.studyTrackId,
        departmentId: params.departmentId,
        status: params.status,

        search: params.search,
        milestone: params.milestone,
        missingSecondGrader: params.missingSecondGrader,
        missingSupervisor: params.missingSupervisor,
        lastMilestone: params.lastMilestone,
        ethesisReadyStudentStarted: params.ethesisReadyStudentStarted,
        hideStudentStartedEthesis: params.hideStudentStartedEthesis,
        isThesisLate: params.isThesisLate,
        isThesisVeryLate: params.isThesisVeryLate,
        onlyCurrent: params.onlyCurrent,
        language,
        ...params.order,
      },
    })

    return data
  }

  const { data, ...rest } = useQuery({ queryKey, queryFn })

  return {
    theses: data?.theses,
    totalCount: data?.totalCount ?? 0,
    availableMilestones: data?.availableMilestones ?? [],
    availableActionNeeded: data?.availableActionNeeded ?? {},
    ...rest,
  }
}

export type CsvRowsPer = 'thesis' | 'supervision'

export const useExportThesesCsv = (params: UsePaginatedThesesParams) => {
  const { i18n } = useTranslation()
  const { language } = i18n

  const exportCsv = async (
    filename = 'theses.csv',
    rowsPer: CsvRowsPer = 'thesis'
  ) => {
    const endpoint = '/theses/csv'

    const { data } = await apiClient.get(endpoint, {
      params: {
        onlyAuthored: params.onlyAuthored,
        onlySupervised: params.onlySupervised,
        onlySeminarSupervised: params.onlySeminarSupervised,
        programId: params.programId,
        studyTrackId: params.studyTrackId,
        departmentId: params.departmentId,
        status: params.status,

        search: params.search,
        milestone: params.milestone,
        missingSecondGrader: params.missingSecondGrader,
        missingSupervisor: params.missingSupervisor,
        lastMilestone: params.lastMilestone,
        ethesisReadyStudentStarted: params.ethesisReadyStudentStarted,
        hideStudentStartedEthesis: params.hideStudentStartedEthesis,
        isThesisLate: params.isThesisLate,
        isThesisVeryLate: params.isThesisVeryLate,
        onlyCurrent: params.onlyCurrent,
        language,
        rowsPer,
        ...params.order,
      },
      responseType: 'blob',
    })

    const url = window.URL.createObjectURL(new Blob([data]))
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  }

  return { exportCsv }
}

export const useSingleThesis = (
  id: string | undefined,
  useStudentApi?: boolean,
  onlySeminarSupervised?: boolean
) => {
  const queryKey = ['theses', id, onlySeminarSupervised]

  const queryFn = async (): Promise<ThesisData> => {
    const endpoint = useStudentApi ? `/student/theses/${id}` : `/theses/${id}`
    const { data } = await apiClient.get(endpoint, {
      params: { onlySeminarSupervised },
    })

    return data
  }

  const { data: thesis, ...rest } = useQuery({
    queryKey,
    queryFn,
    enabled: Boolean(id),
  })

  return { thesis, ...rest }
}

export const useThesisStatistics = (params?: {
  programId?: string
  studyTrackId?: string
  departmentId?: string
}) => {
  const queryKey = [
    'theses-statistics',
    params?.programId,
    params?.studyTrackId,
    params?.departmentId,
  ]

  const queryFn = async (): Promise<ThesisStatisticsResponse> => {
    const { data } = await apiClient.get('/theses/statistics', {
      params,
    })

    return data
  }

  const { data: thesisStatistics, ...rest } = useQuery({
    queryKey,
    queryFn,
  })

  return { thesisStatistics, ...rest }
}
