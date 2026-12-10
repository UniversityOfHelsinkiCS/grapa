import * as React from 'react'

import {
  createColumnHelper,
  useTable,
  CellContext,
  CellData,
  ColumnFiltersState,
  SortingState,
  PaginationState,
  RowData,
  RowSelectionState,
  TableFeatures,
} from '@tanstack/react-table'

import { LoggedInUser as User } from '@backend/validators/userResponse'
import { TranslationLanguage } from '@backend/validators/departmentResponse'
import { ProgramData } from '@backend/validators/programResponse'
import { ThesisData as Thesis } from '@backend/validators/thesisResponse'

import Chip from '@mui/material/Chip'
import {
  Box,
  Button,
  Checkbox,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  Select,
  FormControl,
  InputLabel,
  Tabs,
  Tab,
  Link,
  TableCellProps,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import {
  getMilestoneCount,
  hasMilestones,
} from '../../../shared/utils/thesisUtils'
import { StatusLocale } from '../../types'
import dayjs from 'dayjs'
import {
  PriorityHigh,
  Star,
  MoreVert as MoreVertIcon,
  Bedtime,
  Close,
  Check,
  Download,
  ArrowDropDown,
} from '@mui/icons-material'
import usePrograms from '../../hooks/usePrograms'
import type { CsvRowsPer } from '../../hooks/useTheses'
import { PrethesisHelp } from '../PrethesisHelp/PrethesisHelp'
import { useChangeThesisStatusMutation } from '../../hooks/useThesesMutation'
import {
  canApprove,
  canSetEthesisMilestones,
  needsStudentAction,
  needsEthesisAdminAction,
} from '../../util/permissions'
import { THESIS_STATUSES } from '../../../config'
import Popup from '../Common/Popup'
import {
  isThesisLate,
  isThesisVeryLate,
} from '../../../shared/utils/thesisUtils'

import PrethesisTable from '../Common/PrethesisTable'
import {
  prethesisTableFeatures,
  PrethesisTableFeatures,
} from '../Common/prethesisTableFeatures'
import { VisuallyHidden } from '../Common/HiddenLabel'

declare module '@tanstack/react-table' {
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    getCellContext?: (
      context: CellContext<TFeatures, TData, TValue>
    ) => Pick<TableCellProps, 'sx'>
  }
}

const columnHelper = createColumnHelper<PrethesisTableFeatures, Thesis>()

export const DEFAULT_PAGE_SIZE = 25

interface Props {
  rows: Thesis[]
  isLoading?: boolean
  totalCount: number
  onFilterChange: (filters: ColumnFiltersState) => void
  onSortingChange: (sorting: SortingState) => void
  onPaginationChange: (pagination: PaginationState) => void
  onSelection: (selection: RowSelectionState) => void
  onSearch: (query: string) => void
  selection: RowSelectionState
  user: User
  filterViews?: {
    label?: string
    items: Record<
      string,
      { filterModel: ColumnFiltersState; sortingModel: SortingState }
    >
  }[]
  initializeNewThesis: () => void
  isStudentView: boolean
  noAddThesisButton: boolean
  showSupervisors?: boolean
  availableMilestones?: number[]
  onExportCsv?: (rowsPer: CsvRowsPer) => void
  showMilestonePercentage?: boolean
  hideFiltering?: boolean
  showEthesisDateColumn?: boolean
  showGraders?: boolean
  previewRegionId?: string
}

const ThesisTable = ({
  rows,
  isLoading,
  totalCount,
  selection,
  onFilterChange,
  onSortingChange,
  onPaginationChange,
  onSelection,
  onSearch,
  user,
  filterViews,
  noAddThesisButton,
  initializeNewThesis,
  isStudentView,
  showSupervisors,
  availableMilestones = [],
  onExportCsv,
  showMilestonePercentage,
  hideFiltering = false,
  showEthesisDateColumn = false,
  showGraders = false,
  previewRegionId,
}: Props) => {
  const { t, i18n } = useTranslation()
  const { language } = i18n as { language: TranslationLanguage }

  /* Pagination */
  const [pageNumber, setPageNumber] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE)

  const changePage = React.useCallback(
    (page: number) => {
      setPageNumber(page)
      onPaginationChange({ pageIndex: page, pageSize })
    },
    [pageSize, onPaginationChange]
  )

  const { mutateAsync: changeThesisStatus } =
    useChangeThesisStatusMutation(isStudentView)
  const [pendingAction, setPendingAction] = React.useState<'approve' | null>(
    null
  )
  const [bulkSelection, setBulkSelection] = React.useState<Map<string, Thesis>>(
    new Map()
  )

  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null)
  const openMenu = Boolean(anchorEl)
  const handleMenuClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget)
  }
  const handleMenuClose = () => {
    setAnchorEl(null)
  }

  const [exportAnchorEl, setExportAnchorEl] =
    React.useState<null | HTMLElement>(null)
  const exportMenuOpen = Boolean(exportAnchorEl)
  const handleExport = (rowsPer: CsvRowsPer) => {
    setExportAnchorEl(null)
    onExportCsv?.(rowsPer)
  }

  const handleNewThesisClick = () => {
    initializeNewThesis()
  }

  /* FilterView */
  const getFirstFilterView = () => {
    if (!filterViews || !Array.isArray(filterViews) || filterViews.length === 0)
      return null
    return Object.keys(filterViews[0].items)[0]
  }

  const getFilterViewData = (viewId: string | null) => {
    if (!filterViews || !Array.isArray(filterViews) || !viewId) return null
    for (const group of filterViews) {
      if (group.items[viewId]) return group.items[viewId]
    }
    return null
  }

  const [activeBaseView, setActiveBaseView] = React.useState(
    !isStudentView ? getFirstFilterView() : null
  )
  const [activeToggles, setActiveToggles] = React.useState<string[]>([])

  const [debounceTimeout, setDebounceTimeout] = React.useState<any>(null)

  const [activeMilestoneFilter, setActiveMilestoneFilter] = React.useState<
    string | null
  >('all')

  const getCombinedFilterItems = (
    baseView: string | null,
    toggles: string[],
    milestone: string | null
  ) => {
    const items: any[] = []

    const baseData = getFilterViewData(baseView)
    if (baseData) items.push(...baseData.filterModel)

    for (const t of toggles) {
      const toggleData = getFilterViewData(t)
      if (toggleData) items.push(...toggleData.filterModel)
    }

    if (milestone && milestone !== 'all') {
      items.push({
        id: 'milestone',
        value: milestone,
      })
    }

    return items
  }

  if (!isStudentView) {
    React.useEffect(() => {
      const data = getFilterViewData(activeBaseView)
      if (data) {
        onFilterChange(
          getCombinedFilterItems(
            activeBaseView,
            activeToggles,
            activeMilestoneFilter
          )
        )
        onSortingChange(data.sortingModel)
      }
    }, [])
  }

  /* Sorting */
  const activeData =
    !isStudentView && activeBaseView ? getFilterViewData(activeBaseView) : null

  const [sortedField, setSortedField] = React.useState<string | null>(
    activeData?.sortingModel[0]?.id || null
  )
  const [sortedDir, setSortedDir] = React.useState<'asc' | 'desc'>(
    activeData?.sortingModel[0]?.desc ? 'desc' : 'asc'
  )

  const handleSortChange = (field: string, dir: 'asc' | 'desc') => {
    setSortedField(field)
    setSortedDir(dir)
    onSortingChange([
      {
        id: field,
        desc: dir === 'desc',
      },
    ])
  }

  /* New thesis button */
  const { programs, isLoading: programsLoading } = !isStudentView
    ? usePrograms({
        includeNotManaged: true,
      })
    : { programs: [] as ProgramData[], isLoading: false }

  const favoritePrograms =
    programs?.filter((p) => user?.favoriteProgramIds?.includes(p.id)) || []
  const allFavProgramsAllowStudentStarted =
    favoritePrograms.length > 0 &&
    favoritePrograms.every((p) => p.options?.allowStudentStartedProcess)

  const newThesisInMenu =
    (programsLoading || allFavProgramsAllowStudentStarted) && !isStudentView

  /* Selection */
  const isSelected = (value: string) => !!selection[value]

  const eligibleRows = React.useMemo(() => {
    return rows.filter((row) => canApprove(row, user))
  }, [rows, user])

  const previousData = React.useRef({
    rowCount: pageSize,
    totalCount: totalCount || 0,
    eligibleRowsLength: 0,
    rows: [] as Thesis[],
  })

  React.useEffect(() => {
    if (!isLoading) {
      previousData.current.rowCount = rows.length
      previousData.current.eligibleRowsLength = eligibleRows.length
      if (rows.length > 0) {
        previousData.current.rows = rows
      }
    }
    if (totalCount !== undefined) {
      previousData.current.totalCount = totalCount
    }
  }, [isLoading, rows.length, eligibleRows.length, totalCount])

  const skeletonCount =
    rows.length > 0 ? rows.length : Math.max(1, previousData.current.rowCount)

  const getAuthorNames = (thesis: Thesis) =>
    thesis.authors
      .toSorted((a, b) => a.lastName.localeCompare(b.lastName))
      .map(
        (author) =>
          `${author.lastName} ${author.firstName} ${author.studentNumber ? `(${author.studentNumber})` : ''}`
      )
      .join(', ')

  const getStatusLabel = (thesis: Thesis) => {
    const status = thesis.status as keyof typeof StatusLocale
    const isEthesisStudentStarted =
      status === 'ETHESIS' &&
      thesis.program?.options?.allowStudentStartedProcess

    const translationKey: string = isEthesisStudentStarted
      ? 'thesisStages:ethesis_studentstarted'
      : StatusLocale[status]

    if (thesis.isIdle) {
      return `${t(translationKey)} (${t('thesisStages:idle')})`
    }

    if (isThesisLate(thesis.targetDate) && status === 'IN_PROGRESS') {
      return `${t(translationKey)} (${t('thesisStages:late')})`
    }

    return t(translationKey)
  }

  const hasEligibleRowsToDisplay =
    isLoading && rows.length === 0
      ? previousData.current.eligibleRowsLength > 0
      : eligibleRows.length > 0

  const tableData =
    isLoading && rows.length === 0 ? previousData.current.rows : rows

  const isPrimarySupervisor = (thesis: Thesis) =>
    thesis.supervisions.some(
      (supervision) =>
        supervision.user?.id == user?.id && supervision.isPrimarySupervisor
    )

  const needsAction = (thesis: Thesis) =>
    (user &&
      (canApprove(thesis, user) ||
        canSetEthesisMilestones(thesis, user) ||
        needsEthesisAdminAction(thesis, user))) ||
    needsStudentAction(thesis, isStudentView)

  const hasIndicators = tableData.some(
    (thesis) =>
      isPrimarySupervisor(thesis) || needsAction(thesis) || thesis.isIdle
  )

  const columns = columnHelper.columns([
    ...(isStudentView || (!hasEligibleRowsToDisplay && bulkSelection.size === 0)
      ? []
      : [
          columnHelper.display({
            id: 'select',
            size: 50,
            enableSorting: false,
            header: () => {
              const allSelected =
                eligibleRows.length > 0 &&
                eligibleRows.every((row) => bulkSelection.has(row.id))
              const someSelected =
                eligibleRows.some((row) => bulkSelection.has(row.id)) &&
                !allSelected

              return eligibleRows.length > 0 || bulkSelection.size > 0 ? (
                <Checkbox
                  size="small"
                  checked={
                    allSelected ||
                    (eligibleRows.length === 0 && bulkSelection.size > 0)
                  }
                  indeterminate={
                    someSelected ||
                    (eligibleRows.length === 0 && bulkSelection.size > 0)
                  }
                  onChange={(e) => {
                    if (e.target.checked) {
                      const newSelection = new Map(bulkSelection)
                      eligibleRows.forEach((row) =>
                        newSelection.set(row.id, row)
                      )
                      setBulkSelection(newSelection)
                    } else {
                      if (eligibleRows.length === 0) {
                        setBulkSelection(new Map())
                      } else {
                        const newSelection = new Map(bulkSelection)
                        eligibleRows.forEach((row) =>
                          newSelection.delete(row.id)
                        )
                        setBulkSelection(newSelection)
                      }
                    }
                  }}
                />
              ) : null
            },
            cell: ({ row }) => {
              const isEligible = canApprove(row.original, user)
              if (!isEligible) return null
              return (
                <Checkbox
                  size="small"
                  checked={bulkSelection.has(row.original.id)}
                  onChange={(e) => {
                    const newSelection = new Map(bulkSelection)
                    if (e.target.checked) {
                      newSelection.set(row.original.id, row.original)
                    } else {
                      newSelection.delete(row.original.id)
                    }
                    setBulkSelection(newSelection)
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              )
            },
          }),
        ]),
    columnHelper.accessor('program', {
      id: 'programId',
      size: 5,
      enableSorting: !isStudentView,
      cell: (info) => {
        const data = info.getValue()
        return data ? (
          <>
            <Tooltip title={data.name[language]}>
              <Chip
                aria-hidden
                label={data.id}
                variant="outlined"
                sx={{
                  fontFamily: 'monospace',
                }}
              />
            </Tooltip>
            <VisuallyHidden component="span">
              {`${data.id}, ${data.name[language]}`}
            </VisuallyHidden>
          </>
        ) : (
          ''
        )
      },
      header: t('programHeader'),
      enableResizing: true,
    }),
    columnHelper.accessor('topic', {
      size: 800,
      enableSorting: !isStudentView,
      cell: (info) => (
        <Link
          component="button"
          type="button"
          underline="none"
          aria-label={`${info.getValue()}, ${t('thesesPage:showThesisPreview')}`}
          aria-expanded={isSelected(info.row.original.id)}
          aria-controls={previewRegionId}
          sx={{ color: 'inherit', textAlign: 'left' }}
        >
          <Typography variant="small">{info.getValue()}</Typography>
        </Link>
      ),
      header: t('topicHeader'),
      enableResizing: true,
    }),
    columnHelper.accessor('authors', {
      size: 300,
      enableSorting: !isStudentView,
      cell: (info) => (
        <Typography variant="small">
          {getAuthorNames(info.row.original)}
        </Typography>
      ),
      header: t('authorsHeader'),
      enableResizing: true,
    }),
    ...(showSupervisors
      ? [
          columnHelper.accessor('supervisions', {
            id: 'supervisor',
            size: 250,
            enableSorting: false,
            cell: (info) => (
              <Typography variant="small">
                {info
                  .getValue()
                  .map(
                    (supervision) =>
                      `${supervision.user?.lastName} ${supervision.user?.firstName}`
                  )
                  .join(', ')}
              </Typography>
            ),
            header: t('supervisorHeader'),
            enableResizing: true,
          }),
          columnHelper.accessor('supervisions', {
            id: 'supervisionPercentage',
            size: 100,
            enableSorting: false,
            cell: (info) => (
              <Typography variant="small">
                {info
                  .getValue()
                  .map((supervision) => `${supervision.percentage}%`)
                  .join(', ')}
              </Typography>
            ),
            header: t('supervisionPercentageHeader'),
            enableResizing: true,
          }),
        ]
      : []),
    ...(showGraders
      ? [
          columnHelper.accessor('graders', {
            id: 'graders',
            size: 200,
            enableSorting: false,
            cell: (info) => (
              <Typography variant="small">
                {info
                  .getValue()
                  .map(
                    (grader) =>
                      `${grader.user?.lastName} ${grader.user?.firstName}`
                  )
                  .join(', ')}
              </Typography>
            ),
            header: t('gradersHeader'),
            enableResizing: true,
          }),
        ]
      : []),
    columnHelper.accessor('status', {
      size: 50,
      enableSorting: !isStudentView,
      cell: (info) => (
        <>
          <Chip
            aria-hidden
            label={getStatusLabel(info.row.original)}
            variant="outlined"
            sx={{}}
          />
          <VisuallyHidden component="span">
            {getStatusLabel(info.row.original)}
          </VisuallyHidden>
        </>
      ),
      meta: {
        getCellContext(context) {
          const status = context.row.original.status
          const milestone = context.row.original?.milestone
          const milestone_version = context.row.original?.milestoneVersion
          const useMilestones = hasMilestones(
            context.row.original?.program?.options,
            milestone_version
          )

          const milestone_count = getMilestoneCount(
            context.row.original?.program?.options,
            milestone_version
          )

          return useMilestones &&
            milestone_count != undefined &&
            milestone != undefined &&
            status == 'IN_PROGRESS'
            ? {
                sx: {
                  div: {
                    backgroundColor: `hsl(100deg,${20 + (milestone / milestone_count) * 80}%,${100 - (milestone / milestone_count) * 60}%)`,
                  },
                },
              }
            : {}
        },
      },
      header: t('statusHeader'),
      enableResizing: true,
    }),
    ...(showMilestonePercentage
      ? [
          columnHelper.accessor('milestone', {
            id: 'milestonePercentage',
            size: 100,
            enableSorting: !isStudentView,
            cell: (info) => {
              const thesis = info.row.original
              const milestone = thesis?.milestone
              const milestone_version = thesis?.milestoneVersion
              const useMilestones = hasMilestones(
                thesis?.program?.options,
                milestone_version
              )
              const milestone_count = getMilestoneCount(
                thesis?.program?.options,
                milestone_version
              )

              if (useMilestones && milestone != undefined && milestone_count) {
                return (
                  <Typography variant="small">
                    {Math.round((milestone / milestone_count) * 100)}%
                  </Typography>
                )
              }
              return <Typography variant="small">-</Typography>
            },
            header: t('thesesPage:milestonePercentageHeader'),
            enableResizing: true,
          }),
        ]
      : []),
    ...(showEthesisDateColumn
      ? [
          columnHelper.accessor('ethesisDate', {
            size: 30,
            enableSorting: !isStudentView,
            cell: (info) => {
              const val = info.getValue()
              return (
                <Typography variant="small">
                  {val ? dayjs(val).format('YYYY-MM-DD') : '-'}
                </Typography>
              )
            },
            header: t('ethesisDateHeader'),
            enableResizing: true,
          }),
        ]
      : []),
    columnHelper.accessor('startDate', {
      size: 30,
      enableSorting: !isStudentView,
      cell: (info) => (
        <Typography variant="small">
          {dayjs(info.getValue()).format('YYYY-MM-DD')}
        </Typography>
      ),
      header: t('startDateHeader'),
      enableResizing: true,
    }),
    columnHelper.accessor('targetDate', {
      size: 30,
      enableSorting: !isStudentView,
      cell: (info) => (
        <Typography variant="small">
          {dayjs(info.getValue()).format('YYYY-MM-DD')}
        </Typography>
      ),
      header: t('targetDateHeader'),
      meta: {
        getCellContext: (context) => {
          const targetDate = context.row.original.targetDate
          const status = context.row.original.status
          const isIdle = context.row.original.isIdle
          return {
            sx: {
              backgroundColor: isIdle
                ? '#c8d7ff'
                : targetDate && status == 'IN_PROGRESS'
                  ? isThesisVeryLate(targetDate)
                    ? '#ffc8c8'
                    : isThesisLate(targetDate)
                      ? '#fff6c8'
                      : ''
                  : '',
            },
          }
        },
      },
      enableResizing: true,
    }),
    ...(tableData.some((row) => row.waysOfWorkingValidUntil)
      ? [
          columnHelper.accessor('waysOfWorkingValidUntil', {
            id: 'waysOfWorkingValidUntil',
            size: 30,
            enableSorting: !isStudentView,
            cell: (info) => (
              <Typography variant="small">
                {info.getValue()
                  ? dayjs(info.getValue() as string).format('YYYY-MM-DD')
                  : '-'}
              </Typography>
            ),
            header: () => (
              <Tooltip title={t('validUntilTooltip')} placement="top">
                <Box component="span">{t('validUntilHeader')}</Box>
              </Tooltip>
            ),
            enableResizing: true,
            meta: {
              getCellContext: (context) => {
                const validUntil = context.row.original.waysOfWorkingValidUntil
                const status = context.row.original.status
                if (!validUntil || status !== 'IN_PROGRESS') return {}
                const daysUntil = dayjs(validUntil).diff(dayjs(), 'day')
                return {
                  sx: {
                    backgroundColor:
                      daysUntil < 0
                        ? '#ffc8c8' // past due — red
                        : daysUntil <= 60
                          ? '#fff6c8' // within 2 months — yellow
                          : '',
                  },
                }
              },
            },
          }),
        ]
      : []),
    ...(!hasIndicators
      ? []
      : [
          columnHelper.display({
            id: 'actions',
            size: 0,
            enableSorting: false,
            cell: (info) => (
              <Stack direction="row">
                {isPrimarySupervisor(info.row.original) ? (
                  <>
                    <Tooltip title={t('thesesPage:primarySupervisorTooltip')}>
                      <Box aria-hidden sx={{ p: 1, display: 'inline-flex' }}>
                        <Star
                          sx={{
                            color: 'primary.main',
                          }}
                        ></Star>
                      </Box>
                    </Tooltip>
                    <VisuallyHidden component="span">
                      {t('thesesPage:primarySupervisorTooltip')}
                    </VisuallyHidden>
                  </>
                ) : null}

                {needsAction(info.row.original) ? (
                  <>
                    <Tooltip title={t('thesesPage:actionRequiredTooltip')}>
                      <Box aria-hidden sx={{ p: 1, display: 'inline-flex' }}>
                        <PriorityHigh
                          sx={{
                            color: 'primary.main',
                          }}
                        ></PriorityHigh>
                      </Box>
                    </Tooltip>
                    <VisuallyHidden component="span">
                      {t('thesesPage:actionRequiredTooltip')}
                    </VisuallyHidden>
                  </>
                ) : null}

                {info.row.original?.isIdle ? (
                  <>
                    <Tooltip title={t('thesisStages:idle')}>
                      <Box aria-hidden sx={{ p: 1, display: 'inline-flex' }}>
                        <Bedtime
                          sx={{
                            color: 'primary.main',
                          }}
                        ></Bedtime>
                      </Box>
                    </Tooltip>
                    <VisuallyHidden component="span">
                      {t('thesisStages:idle')}
                    </VisuallyHidden>
                  </>
                ) : null}
              </Stack>
            ),
            header: () => (
              <VisuallyHidden component="span">
                {t('thesesTableToolbar:actionNeeded')}
              </VisuallyHidden>
            ),
            enableResizing: true,
          }),
        ]),
  ])

  const table = useTable({
    data: tableData,
    features: prethesisTableFeatures,
    columns,
    manualSorting: true,
    columnResizeMode: 'onChange',
    getRowId: (row) => row.id,
  })

  const paginationTotalCount = totalCount ?? previousData.current.totalCount
  const hidePagination = isStudentView && paginationTotalCount <= pageSize

  const selectedTheses = Array.from(bulkSelection.values())
  const selectedApprovable = selectedTheses.filter((t) => canApprove(t, user))

  const showNewThesisButton = !noAddThesisButton && !newThesisInMenu
  const showNewThesisMenu = !noAddThesisButton && newThesisInMenu

  const newThesisButton = (
    <Button
      variant="contained"
      size="small"
      sx={{
        fontSize: '12px',
        height: 24,
        px: 2,
        fontWeight: 700,
        boxShadow: 0,
      }}
      onClick={handleNewThesisClick}
    >
      {t('thesesTableToolbar:newThesisButton')}
    </Button>
  )

  const studentToolbar = showNewThesisButton ? (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'flex-end',
        borderBottom: 1,
        borderColor: 'divider',
        mb: 2,
      }}
    >
      <Stack direction="row" sx={{ gap: 2, pb: 1, alignItems: 'center' }}>
        {newThesisButton}
      </Stack>
    </Box>
  ) : null

  const staffToolbar = (
    <>
      {/* Row 1: Main Views and Actions */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          borderBottom: 1,
          borderColor: 'divider',
          mb: 2,
        }}
      >
        {/* Base View Tabs */}
        {!isStudentView &&
        filterViews &&
        Array.isArray(filterViews) &&
        filterViews[0] ? (
          <Tabs
            value={activeBaseView}
            onChange={(_, newValue) => {
              const viewData = filterViews[0].items[newValue]
              setActiveBaseView(newValue)
              setActiveToggles([])
              setActiveMilestoneFilter('all')

              const newDir = viewData.sortingModel[0]?.desc ? 'desc' : 'asc'
              const newField = viewData.sortingModel[0]?.id
              handleSortChange(newField, newDir)

              onFilterChange(getCombinedFilterItems(newValue, [], 'all'))
              changePage(0)
            }}
            sx={{
              minHeight: 'auto',
              '& .MuiTabs-indicator': {
                height: 3,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
              },
            }}
          >
            {Object.keys(filterViews[0].items).map((filterView) => (
              <Tab
                key={filterView}
                value={filterView}
                label={
                  <Tooltip
                    title={t(
                      `thesesTableToolbar:filterViews:${filterView}:tooltip`
                    )}
                  >
                    <Box component="span">
                      {t(`thesesTableToolbar:filterViews:${filterView}:name`)}
                    </Box>
                  </Tooltip>
                }
                sx={{
                  textTransform: 'none',
                  minHeight: 'auto',
                  py: 1.5,
                  px: 3,
                  fontSize: '0.95rem',
                  fontWeight: activeBaseView === filterView ? 700 : 500,
                }}
              />
            ))}
          </Tabs>
        ) : (
          <Box />
        )}

        {/* Global Actions */}
        <Stack direction="row" sx={{ gap: 2, pb: 1, alignItems: 'center' }}>
          {selectedApprovable.length > 0 && (
            <Button
              variant="contained"
              color="primary"
              size="small"
              sx={{
                fontSize: '12px',
                height: 24,
                px: 2,
                fontWeight: 700,
                boxShadow: 0,
              }}
              onClick={() => setPendingAction('approve')}
            >
              {t('approveButton', 'Approve')} ({selectedApprovable.length})
            </Button>
          )}

          {showNewThesisButton && newThesisButton}

          {showNewThesisMenu && (
            <Box>
              <IconButton onClick={handleMenuClick} size="small">
                <MoreVertIcon />
              </IconButton>
              <Menu
                anchorEl={anchorEl}
                open={openMenu}
                onClose={handleMenuClose}
              >
                <MenuItem
                  onClick={() => {
                    handleMenuClose()
                    handleNewThesisClick()
                  }}
                >
                  {t('thesesTableToolbar:newThesisButton')}
                </MenuItem>
              </Menu>
            </Box>
          )}

          {!hideFiltering && !isStudentView && (
            <PrethesisHelp
              text={t('help:table')}
              sx={{ height: 24 }}
            ></PrethesisHelp>
          )}
        </Stack>
      </Box>

      {/* Row 2: Table Filters and Search */}
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center' }}
      >
        {/* Table Data Filters */}
        <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
          {!isStudentView &&
            filterViews &&
            Array.isArray(filterViews) &&
            filterViews[1] && (
              <Stack
                direction="row"
                sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
              >
                {filterViews[1].label && (
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: 'text.secondary',
                      mr: 0.5,
                    }}
                  >
                    {filterViews[1].label}:
                  </Typography>
                )}
                {Object.keys(filterViews[1].items).map((filterView) => {
                  const isChecked = activeToggles.includes(filterView)
                  return (
                    <Tooltip
                      key={filterView}
                      title={t(
                        `thesesTableToolbar:filterViews:${filterView}:tooltip`
                      )}
                    >
                      <Chip
                        {...(isChecked && {
                          icon: <Check fontSize="small" />,
                        })}
                        label={t(
                          `thesesTableToolbar:filterViews:${filterView}:name`
                        )}
                        color={isChecked ? 'primary' : 'default'}
                        variant={isChecked ? 'filled' : 'outlined'}
                        onClick={() => {
                          let newToggles = [...activeToggles]
                          if (isChecked) {
                            newToggles = newToggles.filter(
                              (t) => t !== filterView
                            )
                          } else {
                            newToggles.push(filterView)
                          }
                          setActiveToggles(newToggles)
                          onFilterChange(
                            getCombinedFilterItems(
                              activeBaseView,
                              newToggles,
                              activeMilestoneFilter
                            )
                          )
                          changePage(0)
                        }}
                      />
                    </Tooltip>
                  )
                })}
                {activeToggles.length > 0 && (
                  <IconButton
                    size="small"
                    onClick={() => {
                      setActiveToggles([])
                      onFilterChange(
                        getCombinedFilterItems(
                          activeBaseView,
                          [],
                          activeMilestoneFilter
                        )
                      )
                      changePage(0)
                    }}
                    sx={{ padding: '2px' }}
                  >
                    <Close fontSize="small" />
                  </IconButton>
                )}
              </Stack>
            )}

          {!isStudentView && availableMilestones.length > 0 && (
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel id="milestone-filter-label">
                {t('thesesTableToolbar:milestone')}
              </InputLabel>
              <Select
                labelId="milestone-filter-label"
                id="milestone-filter"
                value={activeMilestoneFilter}
                label={t('thesesTableToolbar:milestone')}
                onChange={(e) => {
                  const val = e.target.value as string
                  setActiveMilestoneFilter(val)
                  onFilterChange(
                    getCombinedFilterItems(activeBaseView, activeToggles, val)
                  )
                  changePage(0)
                }}
              >
                <MenuItem value="all">{t('thesesTableToolbar:all')}</MenuItem>
                {Array.from(
                  new Set([
                    ...availableMilestones,
                    ...(activeMilestoneFilter !== 'all'
                      ? [Number(activeMilestoneFilter)]
                      : []),
                  ])
                )
                  .sort((a, b) => a - b)
                  .map((milestoneVal) => (
                    <MenuItem key={milestoneVal} value={String(milestoneVal)}>
                      {milestoneVal}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>
          )}
        </Stack>

        {/* Search Input and Export */}
        {!isStudentView && (
          <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
            {onExportCsv && (
              <Box>
                <Tooltip title={t('common:exportCsvTooltip')} placement="top">
                  <Button
                    id="export-csv-button"
                    variant="outlined"
                    color="secondary"
                    startIcon={<Download />}
                    endIcon={<ArrowDropDown />}
                    aria-haspopup="menu"
                    aria-controls={
                      exportMenuOpen ? 'export-csv-menu' : undefined
                    }
                    aria-expanded={exportMenuOpen}
                    sx={{
                      height: 40,
                      fontWeight: 600,
                      textTransform: 'none',
                      whiteSpace: 'nowrap',
                    }}
                    onClick={(event) => setExportAnchorEl(event.currentTarget)}
                  >
                    {t('common:exportCsv')}
                  </Button>
                </Tooltip>
                <Menu
                  id="export-csv-menu"
                  anchorEl={exportAnchorEl}
                  open={exportMenuOpen}
                  onClose={() => setExportAnchorEl(null)}
                  slotProps={{
                    list: { 'aria-labelledby': 'export-csv-button' },
                  }}
                >
                  <MenuItem onClick={() => handleExport('thesis')}>
                    {t('common:exportCsvPerThesis')}
                  </MenuItem>
                  <MenuItem onClick={() => handleExport('supervision')}>
                    {t('common:exportCsvPerSupervision')}
                  </MenuItem>
                </Menu>
              </Box>
            )}

            <TextField
              size="small"
              type="search"
              placeholder={t('thesesTableToolbar:search')}
              aria-label={t('thesesTableToolbar:search')}
              variant="outlined"
              onChange={(e) => {
                if (debounceTimeout != null) {
                  clearTimeout(debounceTimeout)
                }
                setDebounceTimeout(
                  setTimeout(() => {
                    onSearch(e.target.value)
                    changePage(0)
                  }, 400)
                )
              }}
            />
          </Stack>
        )}
      </Stack>
    </>
  )

  const toolbar = isStudentView ? studentToolbar : staffToolbar

  return (
    <>
      <PrethesisTable
        table={table}
        label={t('common:theses')}
        isLoading={isLoading}
        skeletonCount={skeletonCount}
        onRowClick={(row) => {
          onSelection({
            [row.original.id]: true,
          })
        }}
        isSelected={(row: any) =>
          isSelected(row.id) || bulkSelection.has(row.id)
        }
        isRowDimmed={(row) =>
          !!row.original.isIdle || row.original.status === 'DRAFT'
        }
        pagination={
          hidePagination
            ? undefined
            : {
                totalCount: paginationTotalCount,
                page: pageNumber,
                pageSize: pageSize,
                onPageChange: changePage,
                onPageSizeChange: (newPageSize) => {
                  setPageSize(newPageSize)
                  onPaginationChange({
                    pageIndex: pageNumber,
                    pageSize: newPageSize,
                  })
                },
              }
        }
        sorting={{
          sortedField,
          sortedDir,
          onSortChange: handleSortChange,
        }}
        toolbar={toolbar}
      />
      <Popup
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={t('approveButtonConfirmTitle')}
        onSubmit={async () => {
          if (pendingAction === 'approve') {
            await changeThesisStatus({
              theses: selectedApprovable,
              status: THESIS_STATUSES.IN_PROGRESS,
            })
            setBulkSelection(
              new Map(
                Array.from(bulkSelection.entries()).filter(
                  ([id]) => !selectedApprovable.find((t) => t.id === id)
                )
              )
            )
          }
          setPendingAction(null)
        }}
        submitText={t('submitButton')}
        cancelText={t('cancelButton')}
      >
        <>
          <Typography>{t('approveBulkButtonConfirmContent')}</Typography>
          <Box sx={{ mt: 2, maxHeight: 300, overflowY: 'auto' }}>
            <List dense disablePadding>
              {selectedApprovable.map((thesis) => (
                <ListItem
                  key={thesis.id}
                  disableGutters
                  sx={{ alignItems: 'flex-start' }}
                >
                  <ListItemText
                    primary={
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {thesis.topic}
                      </Typography>
                    }
                    secondary={
                      <Typography variant="caption" color="text.secondary">
                        {getAuthorNames(thesis)}
                      </Typography>
                    }
                  />
                </ListItem>
              ))}
            </List>
          </Box>
        </>
      </Popup>
    </>
  )
}

export default ThesisTable
