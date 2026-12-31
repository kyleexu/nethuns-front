import { t } from '../i18n'
import { Select } from './Select'

type Props = {
  initialBalance: string
  feeMode: string
  feeInput: string
  onBalance: (value: string) => void
  onFeeMode: (value: string) => void
  onFeeInput: (value: string) => void
}

export function RunCapitalFields({ initialBalance, feeMode, feeInput, onBalance, onFeeMode, onFeeInput }: Props) {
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
      <div className="field">
        <span>{t('计费方式')}</span>
        <Select
          label={t('计费方式')}
          value={feeMode}
          options={[
            { value: 'RATE', label: t('按比例') },
            { value: 'FIXED', label: t('按笔') },
          ]}
          onChange={onFeeMode}
        />
      </div>
      <div className="field">
        <span>{feeMode === 'FIXED' ? t('每笔金额') : t('比例 %')}</span>
        <input
          className="num"
          type="number"
          min="0"
          step="0.01"
          aria-label={feeMode === 'FIXED' ? t('每笔金额') : t('比例 %')}
          value={feeInput}
          onChange={(event) => onFeeInput(event.target.value)}
        />
      </div>
    </>
  )
}
