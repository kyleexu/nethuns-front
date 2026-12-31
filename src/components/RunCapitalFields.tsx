import { t } from '../i18n'
import { feeSummary } from '../fee'
import type { FeeTemplate } from '../types'
import { Select } from './Select'

type Props = {
  initialBalance: string
  feeTemplateId: string
  templates: FeeTemplate[]
  onBalance: (value: string) => void
  onTemplate: (value: string) => void
}

export function RunCapitalFields({ initialBalance, feeTemplateId, templates, onBalance, onTemplate }: Props) {
  return (
    <>
      <div className="field">
        <span>{t('初始金额')}</span>
        <input
          className="num"
          type="number"
          min="1"
          step="1"
          aria-label={t('初始金额')}
          value={initialBalance}
          onChange={(event) => onBalance(event.target.value)}
        />
      </div>
      <div className="field fee-template-field">
        <span>{t('手续费模板')}</span>
        <Select
          label={t('手续费模板')}
          value={feeTemplateId}
          placeholder={t('请选择手续费模板')}
          options={templates.map((item) => ({ value: item.id, label: feeSummary(item) }))}
          onChange={onTemplate}
        />
      </div>
    </>
  )
}
