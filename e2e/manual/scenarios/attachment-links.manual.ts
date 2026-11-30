import type { Page } from '@playwright/test'

import { THESES } from '../../../src/server/test/manual/demoData'
import { expect, manualTest } from '../fixtures'
import type { Translate } from '../translate'
import {
  featureLabel,
  openNewThesisForm,
  openSettings,
  openSupervisedTheses,
  openThesis,
  same,
  toggleFeature,
} from '../steps'

// Supervised by the narrator, the mid-point version is in progress
const THESIS = THESES[0]
const TOPIC_DESCRIPTION = {
  fi: 'https://docs.example.com/aihekuvaus',
  sv: 'https://docs.example.com/amnesbeskrivning',
  en: 'https://docs.example.com/topic-description',
}
const MID_POINT_VERSION = {
  fi: 'https://docs.example.com/valivaihe',
  sv: 'https://docs.example.com/mellanfas',
  en: 'https://docs.example.com/mid-point-version',
}

// Each appendix of the form has its own link field and button
const addLinkButton = (page: Page, t: Translate, field: string) => {
  const name = t('thesisForm:addLink')
  return page
    .locator('div')
    .filter({ has: page.getByLabel(field, { exact: true }) })
    .filter({ has: page.getByRole('button', { name }) })
    .last()
    .getByRole('button', { name })
}

manualTest(
  'Linkit tiedostojen sijaan',
  {
    annotation: [
      { type: 'en', description: 'Links instead of files' },
      { type: 'sv', description: 'Länkar i stället för filer' },
      { type: 'setting', description: 'allowAttachmentLinks' },
    ],
  },
  async ({ page, demo, caption, click, hover, fill, curtain, lang, t }) => {
    const steps = { page, click, hover, caption, t }
    await demo.seed()
    await demo.loginAsManager()
    await openSettings(page, t, featureLabel(page, t, 'allowAttachmentLinks'))

    await toggleFeature(steps, 'allowAttachmentLinks', {
      fi: 'Kun linkit on sallittu, tiedoston lataamisen sijaan voi antaa linkin, esimerkiksi pilvipalvelussa jaettuun dokumenttiin.',
      sv: 'När länkar är tillåtna kan man ge en länk i stället för att ladda upp en fil, till exempel till ett dokument som delas i en molntjänst.',
      en: 'With links allowed, a link can be given instead of uploading a file, like a document shared in a cloud service.',
    })
    await hover(featureLabel(page, t, 'allowMilestoneAttachments'))
    await caption({
      fi: 'Linkin voi antaa aihekuvaukselle ja työskentelysopimukselle. Kun myös etappien tiedostot on sallittu, linkin voi liittää myös etappiin.',
      sv: 'En länk kan ges för ämnesbeskrivningen och överenskommelsen om handledning. När även filer för milstolpar är tillåtna kan en länk också bifogas till en milstolpe.',
      en: 'A link can be given for the topic description and the ways of working agreement. When milestone files are allowed too, a link can also be attached to a milestone.',
    })
    await toggleFeature(steps, 'allowMilestoneAttachments')

    await curtain(same(t('navbar:supervisedTheses')), () =>
      openSupervisedTheses(page, t)
    )
    const form = await openNewThesisForm(steps)
    const fieldLabel = t('thesisForm:researchPlanLink')
    const field = form.getByLabel(fieldLabel, { exact: true })
    await hover(field)
    await caption({
      fi: 'Tutkielmalomakkeella tiedoston lataamisen alla on nyt kenttä linkille.',
      sv: 'På avhandlingsblanketten finns nu ett fält för en länk under filuppladdningen.',
      en: 'On the thesis form, there is now a field for a link below the file upload.',
    })
    await fill(field, TOPIC_DESCRIPTION[lang])
    await click(addLinkButton(page, t, fieldLabel))
    const link = form.getByRole('link', { name: TOPIC_DESCRIPTION[lang] })
    await expect(link).toHaveAttribute('target', '_blank')
    await hover(link)
    await caption({
      fi: 'Linkki näkyy liitteenä tiedoston tavoin. Se avautuu uuteen välilehteen, ja sen voi poistaa.',
      sv: 'Länken visas som en bilaga på samma sätt som en fil. Den öppnas i en ny flik och kan tas bort.',
      en: 'The link is shown as an appendix just like a file. It opens in a new tab and can be removed.',
    })

    await curtain(same(t('navbar:supervisedTheses')), () =>
      openSupervisedTheses(page, t)
    )
    const thesis = await openThesis(steps, THESIS.topic[lang])
    const currentStep = thesis.locator('li[aria-current="step"]')
    const addLink = currentStep.getByRole('button', {
      name: t('thesisForm:addLink'),
    })
    await hover(addLink)
    await caption({
      fi: 'Käynnissä olevaan etappiin voi nyt liittää tiedostojen lisäksi linkkejä. Ne lasketaan samaan viiden tiedoston enimmäismäärään.',
      sv: 'Till den pågående milstolpen kan man nu bifoga länkar utöver filer. De räknas in i samma maxantal på fem filer.',
      en: 'Besides files, links can now be attached to the milestone in progress. They count towards the same limit of five files.',
    })
    await click(addLink)
    const dialog = page.getByRole('dialog', { name: t('thesisForm:addLink') })
    await fill(
      dialog.getByLabel(t('progressView:link'), { exact: true }),
      MID_POINT_VERSION[lang]
    )
    await click(dialog.getByRole('button', { name: t('thesisForm:addLink') }))
    await expect(dialog).toBeHidden()
    const milestoneLink = currentStep.getByRole('link', {
      name: MID_POINT_VERSION[lang],
    })
    await expect(milestoneLink).toHaveAttribute('href', MID_POINT_VERSION[lang])
    await hover(milestoneLink)
  }
)
